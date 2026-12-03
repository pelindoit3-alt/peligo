import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../lib/db';

// PUT update room booking status by id
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { status, notes } = body;

    const validStatuses = ['Menunggu', 'Disetujui', 'Selesai', 'Ditolak', 'Dibatalkan'];
    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json({ error: 'Status tidak valid' }, { status: 400 });
    }

    const fields: string[] = ['status = $1'];
    const values: unknown[] = [status];
    let idx = 2;

    if (notes !== undefined) {
      fields.push(`notes = $${idx}`);
      values.push(notes);
      idx++;
    }

    values.push(id);
    const result = await pool.query(
      `UPDATE peminjaman_ruangan SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Peminjaman ruangan tidak ditemukan' }, { status: 404 });
    }

    return NextResponse.json({ booking: result.rows[0] });
  } catch (error) {
    console.error('PUT /api/room-bookings/[id] error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}

// DELETE room booking by id
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await pool.query('DELETE FROM peminjaman_ruangan WHERE id = $1', [id]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/room-bookings/[id] error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
