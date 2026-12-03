import { NextRequest, NextResponse } from 'next/server';
import pool from '../../lib/db';

interface RoomBookingRow {
  id: string;
  user_id?: string | null;
  borrower_name: string;
  nip?: string;
  division?: string;
  phone?: string;
  room_id?: string | null;
  room_name: string;
  location?: string;
  start_date: string;
  start_time: string;
  end_date: string;
  end_time: string;
  duration?: string;
  participants?: number;
  agenda: string;
  notes?: string;
  status: string;
  request_date?: string;
}

function parseDateTime(dateStr: string, timeStr: string = '17:00'): Date | null {
  if (!dateStr || dateStr.trim() === '-' || dateStr === 'undefined' || dateStr === 'null') return null;
  try {
    let formattedDate = dateStr.trim();
    if (formattedDate.includes('/')) {
      const parts = formattedDate.split('/');
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          formattedDate = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        } else {
          formattedDate = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
      }
    }
    const time = timeStr && timeStr !== '-' ? timeStr.trim() : '17:00';
    const parsed = new Date(`${formattedDate}T${time}:00`);
    return isNaN(parsed.getTime()) ? null : parsed;
  } catch {
    return null;
  }
}

// GET all room bookings (optionally filtered by user_id)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('user_id');

    const result = userId
      ? await pool.query<RoomBookingRow>(
          'SELECT * FROM peminjaman_ruangan WHERE user_id = $1 ORDER BY request_date DESC',
          [userId]
        )
      : await pool.query<RoomBookingRow>(
          'SELECT * FROM peminjaman_ruangan ORDER BY request_date DESC'
        );

    const data = result.rows;
    const now = new Date();

    for (const item of data) {
      if ((item.status === 'Menunggu' || item.status === 'Disetujui') && item.end_date && item.end_date !== '-') {
        const endDateTime = parseDateTime(item.end_date, item.end_time);
        if (endDateTime && now > endDateTime) {
          await pool.query('UPDATE peminjaman_ruangan SET status = $1 WHERE id = $2', ['Selesai', item.id]);
          item.status = 'Selesai';
        }
      }
    }

    return NextResponse.json({ bookings: data });
  } catch (error) {
    console.error('GET /api/room-bookings error:', error);
    return NextResponse.json({ error: 'Gagal memuat data peminjaman ruangan' }, { status: 500 });
  }
}

// POST create new room booking with overlap check
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      user_id,
      borrower_name,
      nip,
      division,
      phone,
      room_id,
      room_name,
      location,
      start_date,
      start_time,
      end_date,
      end_time,
      duration,
      participants,
      agenda,
      notes,
    } = body;

    if (!borrower_name || !room_name || !start_date || !start_time || !end_time || !agenda) {
      return NextResponse.json({ error: 'Data peminjaman ruangan tidak lengkap' }, { status: 400 });
    }

    const effectiveEndDate = end_date || start_date;
    const newStart = parseDateTime(start_date, start_time);
    const newEnd = parseDateTime(effectiveEndDate, end_time);

    if (!newStart || !newEnd || newEnd <= newStart) {
      return NextResponse.json({ error: 'Jam selesai harus setelah jam mulai' }, { status: 400 });
    }

    const isValidUuid = (val: unknown) =>
      typeof val === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

    const safeUserId = isValidUuid(user_id) ? user_id : null;
    const safeRoomId = isValidUuid(room_id) ? room_id : null;

    // Check room availability / schedule overlap
    const existingResult = safeRoomId
      ? await pool.query<RoomBookingRow>(
          `SELECT * FROM peminjaman_ruangan
           WHERE (room_id = $1 OR LOWER(room_name) = LOWER($2))
             AND status IN ('Menunggu', 'Disetujui')`,
          [safeRoomId, room_name]
        )
      : await pool.query<RoomBookingRow>(
          `SELECT * FROM peminjaman_ruangan
           WHERE LOWER(room_name) = LOWER($1)
             AND status IN ('Menunggu', 'Disetujui')`,
          [room_name]
        );

    for (const existing of existingResult.rows) {
      const exStart = parseDateTime(existing.start_date, existing.start_time);
      const exEnd = parseDateTime(existing.end_date || existing.start_date, existing.end_time);
      if (exStart && exEnd && newStart < exEnd && newEnd > exStart) {
        return NextResponse.json(
          {
            error: `Ruangan sudah dipesan pada ${existing.start_date} (${existing.start_time} - ${existing.end_time}) oleh ${existing.borrower_name}. Silakan pilih jam lain.`,
          },
          { status: 409 }
        );
      }
    }

    const now = new Date();
    const dateStr = now.toISOString().slice(2, 10).replace(/-/g, '');
    const rand = String(Math.floor(1000 + Math.random() * 8999));
    const id = `RPT-${dateStr}-${rand}`;

    const safeParticipants = Number.isFinite(Number(participants)) && Number(participants) > 0 ? Number(participants) : 1;

    const result = await pool.query(
      `INSERT INTO peminjaman_ruangan
        (id, user_id, borrower_name, nip, division, phone, room_id, room_name, location,
         start_date, start_time, end_date, end_time, duration, participants, agenda, notes, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'Menunggu')
       RETURNING *`,
      [
        id,
        safeUserId,
        borrower_name,
        nip || '',
        division || '',
        phone || '',
        safeRoomId,
        room_name,
        location || '',
        start_date,
        start_time,
        effectiveEndDate,
        end_time,
        duration || '-',
        safeParticipants,
        agenda,
        notes || '',
      ]
    );

    return NextResponse.json({ booking: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error('POST /api/room-bookings error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}

// DELETE clear all room bookings or by id
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (id) {
      await pool.query('DELETE FROM peminjaman_ruangan WHERE id = $1', [id]);
      return NextResponse.json({ success: true, message: 'Data peminjaman ruangan berhasil dihapus' });
    }

    await pool.query('DELETE FROM peminjaman_ruangan');
    return NextResponse.json({ success: true, message: 'Seluruh riwayat peminjaman ruangan berhasil dibersihkan' });
  } catch (error) {
    console.error('DELETE /api/room-bookings error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
