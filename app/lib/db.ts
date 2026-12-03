import { Pool } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
}

export interface DbAdapter {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

interface SqliteStatement {
  all(...params: unknown[]): Record<string, unknown>[];
  run(...params: unknown[]): { changes: number };
}

interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
}

const UUID_DEFAULT =
  "(lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))))";

const globalForDb = globalThis as typeof globalThis & {
  __peligoPgPool?: Pool;
  __peligoSqlite?: SqliteDatabase;
  __peligoSqliteSchemaVersion?: number;
};

const CURRENT_SQLITE_SCHEMA_VERSION = 2;

function initSqliteDatabase(): SqliteDatabase {
  if (
    globalForDb.__peligoSqlite &&
    globalForDb.__peligoSqliteSchemaVersion === CURRENT_SQLITE_SCHEMA_VERSION
  ) {
    return globalForDb.__peligoSqlite;
  }

  let db = globalForDb.__peligoSqlite;
  if (!db) {
    const getBuiltin = (process as unknown as {
      getBuiltinModule?: (id: string) => { DatabaseSync: new (location: string) => SqliteDatabase } | undefined;
    }).getBuiltinModule;

    const sqliteMod = getBuiltin?.('node:sqlite');
    if (!sqliteMod?.DatabaseSync) {
      throw new Error('node:sqlite tidak tersedia di versi Node.js ini (butuh Node >= 22.5)');
    }
    const { DatabaseSync } = sqliteMod;

    const dataDir = path.join(process.cwd(), 'data');
    fs.mkdirSync(dataDir, { recursive: true });
    const dbPath = path.join(dataDir, 'peligo.sqlite');

    db = new DatabaseSync(dbPath);
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY DEFAULT ${UUID_DEFAULT},
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      nip TEXT DEFAULT '',
      division TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      role TEXT NOT NULL DEFAULT 'Staff',
      status TEXT NOT NULL DEFAULT 'Aktif',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS cars (
      id TEXT PRIMARY KEY DEFAULT ${UUID_DEFAULT},
      name TEXT NOT NULL,
      plate_number TEXT NOT NULL,
      image TEXT DEFAULT '',
      type TEXT DEFAULT 'SUV',
      transmission TEXT DEFAULT 'Automatic',
      fuel TEXT DEFAULT 'Bensin',
      status TEXT DEFAULT 'Tersedia',
      display_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS peminjaman (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      borrower_name TEXT NOT NULL,
      nip TEXT DEFAULT '',
      division TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      car_id TEXT,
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
      request_date TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY DEFAULT ${UUID_DEFAULT},
      name TEXT NOT NULL,
      location TEXT DEFAULT '',
      capacity INTEGER NOT NULL DEFAULT 10,
      facilities TEXT DEFAULT '',
      image TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Tersedia',
      display_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS peminjaman_ruangan (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      borrower_name TEXT NOT NULL,
      nip TEXT DEFAULT '',
      division TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      room_id TEXT,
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
      request_date TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed default users if empty
  const userCountRow = db.prepare('SELECT COUNT(*) AS count FROM users').all()[0];
  const userCount = Number(userCountRow?.count ?? 0);
  if (userCount === 0) {
    const insertUser = db.prepare(
      `INSERT INTO users (username, password_hash, name, nip, division, phone, role, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Aktif')`
    );
    const defaultUsers = [
      ['superadmin', bcrypt.hashSync('superadmin123', 10), 'Super Administrator', 'SA-001', 'Divisi IT & Master', '081200000001', 'Superadmin'],
      ['admin', bcrypt.hashSync('admin123', 10), 'Admin Pool', 'ADM-001', 'Admin Pool', '081200000002', 'Admin'],
      ['staff', bcrypt.hashSync('staff123', 10), 'Staff Umum', 'STF-001', 'Umum', '081200000003', 'Staff'],
      ['operasi', bcrypt.hashSync('staff123', 10), 'Staff Operasi', 'STF-002', 'Operasi Pelabuhan', '081200000004', 'Staff'],
    ];
    for (const u of defaultUsers) {
      insertUser.run(...u);
    }
  }

  // Seed default cars if empty
  const carCountRow = db.prepare('SELECT COUNT(*) AS count FROM cars').all()[0];
  const carCount = Number(carCountRow?.count ?? 0);
  if (carCount === 0) {
    const insertCar = db.prepare(
      `INSERT INTO cars (name, plate_number, image, type, transmission, fuel, status, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const defaultCars = [
      ['Toyota Innova Zenix', 'DA 1150 NF', '/image/DA 1150 NF.png', 'SUV', 'Automatic', 'Bensin', 'Tersedia', 1],
      ['Toyota Innova Zenix', 'DA 1152 NF', '/image/DA 1152 NF.png', 'SUV', 'Automatic', 'Bensin', 'Tersedia', 2],
      ['Toyota Innova Zenix', 'DA 1153 NF', '/image/DA 1153 NF.png', 'SUV', 'Automatic', 'Bensin', 'Tersedia', 3],
    ];
    for (const c of defaultCars) {
      insertCar.run(...c);
    }
  }

  // Seed 2 default meeting rooms if empty
  const roomCountRow = db.prepare('SELECT COUNT(*) AS count FROM rooms').all()[0];
  const roomCount = Number(roomCountRow?.count ?? 0);
  if (roomCount === 0) {
    const insertRoom = db.prepare(
      `INSERT INTO rooms (name, location, capacity, facilities, image, status, display_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const defaultRooms = [
      [
        'Ruang Rapat Barito',
        '',
        20,
        'Smart TV, Proyektor, AC, WiFi, Whiteboard',
        '/image/ruang-rapat-1.svg',
        'Tersedia',
        1,
      ],
      [
        'Ruang Rapat Martapura',
        '',
        12,
        'TV Konferensi, AC, WiFi, Audio Mic',
        '/image/ruang-rapat-2.svg',
        'Tersedia',
        2,
      ],
    ];
    for (const r of defaultRooms) {
      insertRoom.run(...r);
    }
  }

  globalForDb.__peligoSqlite = db;
  globalForDb.__peligoSqliteSchemaVersion = CURRENT_SQLITE_SCHEMA_VERSION;
  return db;
}

function toSqliteValue(value: unknown): string | number | null | Uint8Array {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number' || typeof value === 'string' || value instanceof Uint8Array) {
    return value;
  }
  return String(value);
}

function createSqliteAdapter(): DbAdapter {
  return {
    async query<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<QueryResult<T>> {
      const db = initSqliteDatabase();
      const orderedParams: Array<string | number | null | Uint8Array> = [];

      const sqliteSql = text
        .replace(/\bILIKE\b/gi, 'LIKE')
        .replace(/\$(\d+)/g, (_, numStr: string) => {
          const idx = Number(numStr) - 1;
          orderedParams.push(toSqliteValue(params[idx]));
          return '?';
        });

      const trimmed = sqliteSql.trim().toUpperCase();
      const returnsRows =
        trimmed.startsWith('SELECT') ||
        trimmed.startsWith('PRAGMA') ||
        /\bRETURNING\b/i.test(sqliteSql);

      try {
        const stmt = db.prepare(sqliteSql);
        if (returnsRows) {
          const rows = stmt.all(...orderedParams).map((row) => ({ ...row })) as T[];
          return { rows };
        }
        stmt.run(...orderedParams);
        return { rows: [] };
      } catch (err) {
        const e = err as Error & { code?: string };
        if (e.message?.includes('UNIQUE constraint failed')) {
          e.code = '23505';
        }
        throw e;
      }
    },
  };
}

function getPgPool(): Pool {
  if (!globalForDb.__peligoPgPool) {
    globalForDb.__peligoPgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
  }
  return globalForDb.__peligoPgPool;
}

const pool: DbAdapter = {
  async query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>> {
    const usePg = Boolean(process.env.DATABASE_URL) && process.env.USE_LOCAL_DB !== 'true';
    if (usePg) {
      const result = await getPgPool().query(text, params);
      return { rows: result.rows as T[] };
    }
    return createSqliteAdapter().query<T>(text, params);
  },
};

export default pool;
