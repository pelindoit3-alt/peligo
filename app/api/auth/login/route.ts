import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import pool from '../../../lib/db';

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  name: string;
  nip: string;
  division: string;
  phone: string;
  role: 'Staff' | 'Admin' | 'Superadmin';
  status: string;
}

const isBcryptHash = (val: string) => /^\$2[aby]\$\d{2}\$/.test(val);

export async function POST(request: NextRequest) {
  try {
    const { username, password } = await request.json();

    if (!username || !password || typeof username !== 'string' || typeof password !== 'string') {
      return NextResponse.json({ error: 'Username dan password wajib diisi' }, { status: 400 });
    }

    const cleanUser = username.trim();

    const result = await pool.query<UserRow>(
      `SELECT id, username, password_hash, name, nip, division, phone, role, status
       FROM users
       WHERE (LOWER(username) = LOWER($1) OR LOWER(username) = LOWER($2) OR LOWER(division) = LOWER($1))
         AND status = 'Aktif'`,
      [cleanUser, `staff_${cleanUser}`]
    );

    let matchedUser: UserRow | null = null;
    for (const row of result.rows) {
      const valid = isBcryptHash(row.password_hash)
        ? await bcrypt.compare(password, row.password_hash)
        : row.password_hash === password;

      if (valid) {
        matchedUser = row;
        break;
      }
    }

    if (!matchedUser) {
      return NextResponse.json({ error: 'Username atau password salah' }, { status: 401 });
    }

    const { password_hash: _ignored, ...safeUser } = matchedUser;
    void _ignored;

    return NextResponse.json({ user: safeUser });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Terjadi kesalahan server' }, { status: 500 });
  }
}
