-- Skema PostgreSQL untuk produksi (PLORA - Peminjaman Mobil Dinas & Ruangan Rapat)
-- Jalankan di database PostgreSQL saat naik ke production

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  nip TEXT DEFAULT '',
  division TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Staff',
  status TEXT NOT NULL DEFAULT 'Aktif',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cars (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  plate_number TEXT NOT NULL,
  image TEXT DEFAULT '',
  type TEXT DEFAULT 'SUV',
  transmission TEXT DEFAULT 'Automatic',
  fuel TEXT DEFAULT 'Bensin',
  status TEXT DEFAULT 'Tersedia',
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS peminjaman (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  borrower_name TEXT NOT NULL,
  nip TEXT DEFAULT '',
  division TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  car_id UUID REFERENCES cars(id) ON DELETE SET NULL,
  car_name TEXT NOT NULL,
  plate_number TEXT NOT NULL,
  start_date TEXT NOT NULL,
  start_time TEXT DEFAULT '08:00',
  end_date TEXT DEFAULT '-',
  end_time TEXT DEFAULT '-',
  duration TEXT DEFAULT 'Berjalan',
  destination TEXT NOT NULL,
  purpose TEXT DEFAULT '',
  driver_option TEXT DEFAULT 'Saya Sendiri',
  status TEXT NOT NULL DEFAULT 'Menunggu',
  notes TEXT DEFAULT '',
  request_date TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  location TEXT DEFAULT '',
  capacity INTEGER NOT NULL DEFAULT 10,
  facilities TEXT DEFAULT '',
  image TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Tersedia',
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS peminjaman_ruangan (
  id TEXT PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  borrower_name TEXT NOT NULL,
  nip TEXT DEFAULT '',
  division TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  room_id UUID REFERENCES rooms(id) ON DELETE SET NULL,
  room_name TEXT NOT NULL,
  location TEXT DEFAULT '',
  start_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_date TEXT NOT NULL,
  end_time TEXT NOT NULL,
  duration TEXT DEFAULT '-',
  participants INTEGER DEFAULT 1,
  agenda TEXT NOT NULL,
  notes TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Menunggu',
  request_date TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
