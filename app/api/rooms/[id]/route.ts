import { NextRequest, NextResponse } from 'next/server';
import pool from '../../../lib/db';

// PUT update meeting room by id
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { name, location, capacity, facilities, image, status, display_order } = body;

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    const addField = (key: string, value: unknown) => {
      if (value !== undefined) {
        fields.push(`${key} = $${idx}`);
        values.push(value);
        idx++;
      }
    };

    addField('name', name);
    addField('location', location);
    if (capacity !== undefined) {
      const safeCap = Number(capacity);
      if (Number.isFinite(safeCap) && safeCap > 0) {
        addField('capacity', safeCap);
      }
    }
    addField('facilities', facilities);
    addField('image', image);
    addField('status', status);
    addField('display_order', display_order);

    if (fields.length === 0) {
      return NextResponse.json({ error: 'Tidak ada data untuk diupdate' }, { status: 400 });
    }

    values.push(id);
    const result = await pool.query(
      `UPDATE rooms SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: 'Ruangan tidak ditemukan' }, { status: 404 });
    }

    return NextResponse.json({ room: result.rows[0] });
  } catch (error) {
    console.error('PUT /api/rooms/[id] error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}

// DELETE meeting room by id
export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await pool.query('DELETE FROM rooms WHERE id = $1', [id]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/rooms/[id] error:', error);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
