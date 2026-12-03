import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../lib/db';
import { getRoomDisplaySlug } from '../../../lib/roomSlug';

interface RoomRow {
  id: string;
  name: string;
  location?: string;
  capacity?: number;
  facilities?: string;
  image?: string;
  status?: string;
  display_order?: number;
}

interface RoomBookingRow {
  id: string;
  room_id?: string | null;
  room_name: string;
  borrower_name: string;
  division?: string;
  start_date: string;
  start_time: string;
  end_date?: string;
  end_time: string;
  duration?: string;
  participants?: number;
  agenda: string;
  notes?: string;
  status: string;
  request_date?: string;
}

// Display aktif mulai 10 menit sebelum jam mulai hingga jam selesai (untuk booking berstatus Disetujui)
const SHOW_IMMEDIATELY_ON_APPROVED = false;
const LEAD_TIME_MINUTES = 10;

function parseDateTime(dateStr?: string, timeStr: string = '17:00'): Date | null {
  if (!dateStr || dateStr.trim() === '-') return null;
  try {
    let formattedDate = dateStr.trim();
    if (formattedDate.includes('/')) {
      const parts = formattedDate.split('/');
      if (parts.length === 3) {
        formattedDate =
          parts[0].length === 4
            ? `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`
            : `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
    }
    const time = timeStr && timeStr !== '-' ? timeStr.trim() : '17:00';
    const parsed = new Date(`${formattedDate}T${time}:00+08:00`);
    return isNaN(parsed.getTime()) ? null : parsed;
  } catch {
    return null;
  }
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function resolveRoom(rooms: RoomRow[], slug: string): { room: RoomRow | null; permanentSlug: string } {
  const clean = decodeURIComponent(slug).trim().toLowerCase();
  const compact = clean.replace(/[^a-z0-9]+/g, '');

  // 1. Short clean name slug match (e.g. "barito", "martapura")
  const byShortIndex = rooms.findIndex((r, i) => getRoomDisplaySlug(r.name, i + 1) === compact);
  if (byShortIndex >= 0) {
    const r = rooms[byShortIndex];
    return { room: r, permanentSlug: getRoomDisplaySlug(r.name, byShortIndex + 1) };
  }

  // 2. Direct UUID match
  const byIdIndex = rooms.findIndex((r) => r.id.toLowerCase() === clean);
  if (byIdIndex >= 0) {
    const r = rooms[byIdIndex];
    return { room: r, permanentSlug: getRoomDisplaySlug(r.name, byIdIndex + 1) };
  }

  // 3. Full slugified room name match (e.g. "ruang-rapat-barito")
  const bySlugIndex = rooms.findIndex((r) => slugify(r.name) === clean);
  if (bySlugIndex >= 0) {
    const r = rooms[bySlugIndex];
    return { room: r, permanentSlug: getRoomDisplaySlug(r.name, bySlugIndex + 1) };
  }

  // 4. Numbered fallback: ruang-rapat-1, 1, 2
  const numMatch = clean.match(/^(?:ruang-rapat-|ruangan-|room-)?(\d+)$/);
  if (numMatch) {
    const num = Number(numMatch[1]);
    if (num >= 1) {
      const byOrder = rooms.find((r) => Number(r.display_order) === num) || rooms[num - 1];
      if (byOrder) return { room: byOrder, permanentSlug: getRoomDisplaySlug(byOrder.name, num) };
    }
  }

  return { room: null, permanentSlug: '' };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const { searchParams } = new URL(request.url);
    const modeParam = searchParams.get('mode');
    const useScheduleWindow =
      modeParam === 'schedule'
        ? true
        : modeParam === 'immediate'
        ? false
        : !SHOW_IMMEDIATELY_ON_APPROVED;

    const roomsRes = await pool.query<RoomRow>(
      'SELECT * FROM rooms ORDER BY display_order ASC, created_at ASC'
    );
    const { room, permanentSlug } = resolveRoom(roomsRes.rows, slug);

    if (!room) {
      return NextResponse.json({ error: 'Ruangan rapat tidak ditemukan' }, { status: 404 });
    }

    const bookingsRes = await pool.query<RoomBookingRow>(
      `SELECT * FROM peminjaman_ruangan
       WHERE (room_id = $1 OR LOWER(room_name) = LOWER($2))
         AND status = 'Disetujui'
       ORDER BY start_date ASC, start_time ASC`,
      [room.id, room.name]
    );

    const now = new Date();
    const validApproved: Array<RoomBookingRow & { startMs: number; endMs: number }> = [];

    for (const b of bookingsRes.rows) {
      const startDt = parseDateTime(b.start_date, b.start_time);
      const endDt = parseDateTime(b.end_date || b.start_date, b.end_time);

      if (endDt && now > endDt) {
        // Automatically mark expired approved booking as Selesai
        await pool.query('UPDATE peminjaman_ruangan SET status = $1 WHERE id = $2', ['Selesai', b.id]);
        continue;
      }

      validApproved.push({
        ...b,
        startMs: startDt ? startDt.getTime() : 0,
        endMs: endDt ? endDt.getTime() : Number.MAX_SAFE_INTEGER,
      });
    }

    validApproved.sort((a, b) => a.startMs - b.startMs);

    const nowMs = now.getTime();
    const leadMs = LEAD_TIME_MINUTES * 60 * 1000;

    let activeBooking: (RoomBookingRow & { isStartingSoon?: boolean }) | null = null;

    if (useScheduleWindow) {
      // Production rule: show 10 minutes before start_time until end_time
      const found = validApproved.find(
        (b) => nowMs >= b.startMs - leadMs && nowMs <= b.endMs
      );
      if (found) {
        activeBooking = {
          ...found,
          isStartingSoon: nowMs < found.startMs,
        };
      }
    } else {
      // Current mode: show immediately once approved by Admin
      const ongoingOrSoon = validApproved.find(
        (b) => nowMs >= b.startMs - leadMs && nowMs <= b.endMs
      );
      const firstApproved = ongoingOrSoon || validApproved[0] || null;
      if (firstApproved) {
        activeBooking = {
          ...firstApproved,
          isStartingSoon: false,
        };
      }
    }

    const upcomingBookings = validApproved
      .filter((b) => !activeBooking || b.id !== activeBooking.id)
      .slice(0, 3);

    return NextResponse.json({
      room: {
        id: room.id,
        name: room.name,
        location: room.location || '',
        capacity: Number(room.capacity) || 10,
        status: room.status || 'Tersedia',
        permanentSlug,
      },
      activeBooking,
      upcomingBookings,
      displayMode: useScheduleWindow ? 'schedule_10m' : 'immediate_on_approved',
      leadTimeMinutes: LEAD_TIME_MINUTES,
      serverTime: now.toISOString(),
    });
  } catch (error) {
    console.error('GET /api/display/[slug] error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
