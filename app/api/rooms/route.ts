import { NextRequest, NextResponse } from 'next/server';
import pool from '../../lib/db';

// GET all meeting rooms ordered by display_order
export async function GET() {
  try {
    const result = await pool.query('SELECT * FROM rooms ORDER BY display_order ASC, created_at ASC');
    return NextResponse.json({ rooms: result.rows });
  } catch (error) {
    console.error('GET /api/rooms error:', error);
    return NextResponse.json({ error: 'Gagal memuat data ruangan rapat' }, { status: 500 });
  }
}

// POST create new meeting room
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, location, capacity, facilities, image, status } = body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Nama ruangan wajib diisi' }, { status: 400 });
    }

    const maxResult = await pool.query<{ display_order: number }>(
      'SELECT display_order FROM rooms ORDER BY display_order DESC LIMIT 1'
    );
    const nextOrder = Number(maxResult.rows[0]?.display_order ?? 0) + 1;

    const safeCapacity = Number.isFinite(Number(capacity)) && Number(capacity) > 0 ? Number(capacity) : 10;

    const result = await pool.query(
      `INSERT INTO rooms (name, location, capacity, facilities, image, status, display_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        name.trim(),
        location || '',
        safeCapacity,
        facilities || '',
        image || '/image/ruang-rapat-1.svg',
        status || 'Tersedia',
        nextOrder,
      ]
    );

    return NextResponse.json({ room: result.rows[0] }, { status: 201 });
  } catch (error) {
    console.error('POST /api/rooms error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
