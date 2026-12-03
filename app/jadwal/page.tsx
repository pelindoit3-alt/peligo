'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CalendarDays,
  Clock,
  Home,
  History,
  LogOut,
  ArrowLeft,
  ArrowRight,
  DoorOpen,
  RefreshCw,
} from 'lucide-react';
import { INITIAL_ROOMS, RoomData } from '../data/rooms';
import { clearSession } from '../lib/auth';
import BottomNav, { BottomNavItem } from '../components/BottomNav';
import RoomDailyTimeline, { TimelineRoomBooking } from '../components/RoomDailyTimeline';

interface ApiRoomRow {
  id: string;
  name: string;
  location?: string;
  capacity?: number;
  facilities?: string;
  image?: string;
  status?: string;
  display_order?: number;
}

const HOURS = Array.from({ length: 16 }, (_, i) => 7 + i); // 07..22 (covers 07:00 - 23:00)

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T12:00:00+08:00`);
  if (isNaN(dt.getTime())) return isoDate;
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function timeToMinutes(t?: string): number | null {
  if (!t || !t.includes(':')) return null;
  const [hStr, mStr] = t.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function formatDateIndonesian(iso: string): string {
  const dt = new Date(`${iso}T12:00:00+08:00`);
  if (isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function JadwalRuanganPage() {
  const router = useRouter();
  const todayIso = useMemo(() => getTodayIso(), []);
  const tomorrowIso = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);

  const [rooms, setRooms] = useState<RoomData[]>(INITIAL_ROOMS);
  const [bookings, setBookings] = useState<TimelineRoomBooking[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);

  const fetchScheduleData = useCallback(async () => {
    try {
      const [roomsRes, bookingsRes] = await Promise.all([
        fetch('/api/rooms'),
        fetch('/api/room-bookings'),
      ]);
      const [roomsJson, bookingsJson] = await Promise.all([
        roomsRes.json(),
        bookingsRes.json(),
      ]);

      if (Array.isArray(roomsJson.rooms) && roomsJson.rooms.length > 0) {
        const mapped: RoomData[] = (roomsJson.rooms as ApiRoomRow[]).map((r) => ({
          id: r.id,
          name: r.name,
          location: r.location || '',
          capacity: Number(r.capacity) || 10,
          facilities: r.facilities || '-',
          image: r.image || '/image/ruang-rapat-1.svg',
          status: r.status || 'Tersedia',
          displayOrder: r.display_order,
        }));
        setRooms(mapped);
        setSelectedRoomId((prev) => prev || mapped[0].id);
      }

      if (Array.isArray(bookingsJson.bookings)) {
        setBookings(bookingsJson.bookings as TimelineRoomBooking[]);
      }
    } catch (e) {
      console.error('Failed to load room schedule:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchScheduleData();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchScheduleData]);

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const activeRoomBookingsForDate = useMemo(() => {
    if (!activeRoom) return [];
    return bookings
      .filter(
        (b) =>
          b.start_date === selectedDate &&
          (b.status === 'Disetujui' || b.status === 'Menunggu') &&
          (b.room_id === activeRoom.id ||
            b.room_name?.toLowerCase() === activeRoom.name.toLowerCase())
      )
      .sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [bookings, selectedDate, activeRoom]);

  const navItems: BottomNavItem[] = [
    {
      id: 'home',
      label: 'Beranda',
      icon: <Home size={19} />,
      onClick: () => router.push('/dashboard'),
    },
    {
      id: 'jadwal',
      label: 'Jadwal',
      icon: <CalendarDays size={19} />,
      active: true,
      onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
    },
    {
      id: 'riwayat',
      label: 'Riwayat',
      icon: <History size={19} />,
      onClick: () => router.push('/riwayat'),
    },
    {
      id: 'logout',
      label: 'Keluar',
      icon: <LogOut size={19} />,
      danger: true,
      onClick: () => {
        clearSession();
        router.push('/login');
      },
    },
  ];

  return (
    <div className="min-h-screen bg-[#eaf4fd] text-slate-900 font-sans pb-28 pt-5 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top Header */}
        <header className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
            >
              <ArrowLeft size={14} />
              <span>Kembali ke Beranda</span>
            </Link>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Jadwal Ruangan Rapat
            </h1>
            <p className="text-xs text-slate-500">
              Cek slot kosong (07:00 – 23:00 WITA) sebelum mengajukan peminjaman ruangan.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchScheduleData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 shadow-2xs cursor-pointer shrink-0"
          >
            <RefreshCw size={14} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </header>

        {/* ================= DESKTOP VIEW: FULL HORIZONTAL TIMELINE ================= */}
        <div className="hidden md:block">
          <RoomDailyTimeline
            rooms={rooms}
            bookings={bookings}
            todayIso={todayIso}
          />
        </div>

        {/* ================= MOBILE VIEW: CLEAN VERTICAL SCHEDULE (NO CLIPPING) ================= */}
        <div className="md:hidden space-y-4">
          {/* Date Controls Card */}
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayIso)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    selectedDate === todayIso
                      ? 'bg-[#00529c] text-white border-[#00529c]'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(tomorrowIso)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    selectedDate === tomorrowIso
                      ? 'bg-[#00529c] text-white border-[#00529c]'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  Besok
                </button>
              </div>
              <input
                type="date"
                aria-label="Pilih tanggal"
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500"
              />
            </div>

            <p className="text-[11px] font-semibold text-blue-700 bg-blue-50/70 px-3 py-1.5 rounded-xl">
              {formatDateIndonesian(selectedDate)}
            </p>

            {/* Room Selector Tabs */}
            <div
              className="grid gap-1.5 bg-slate-100/80 p-1 rounded-xl"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, rooms.length)}, minmax(0, 1fr))`,
              }}
            >
              {rooms.map((room) => {
                const active = activeRoom?.id === room.id;
                const shortName = room.name.replace(/^Ruang\s+Rapat\s+/i, '');
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setSelectedRoomId(room.id)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 truncate ${
                      active
                        ? 'bg-[#00529c] text-white shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    <DoorOpen size={13} className="shrink-0" />
                    <span className="truncate">{shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Room Summary + Quick Book CTA */}
          {activeRoom && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    {activeRoom.name}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {activeRoomBookingsForDate.length === 0
                      ? 'Kosong seharian — semua jam tersedia'
                      : `${activeRoomBookingsForDate.length} jadwal terisi pada tanggal ini`}
                  </p>
                </div>
                {activeRoom.status !== 'Perawatan' &&
                  activeRoom.status !== 'Tidak Tersedia' && (
                    <Link
                      href={`/peminjaman?type=room&roomId=${encodeURIComponent(
                        activeRoom.id
                      )}&roomName=${encodeURIComponent(activeRoom.name)}`}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
                    >
                      <span>Booking</span>
                      <ArrowRight size={13} />
                    </Link>
                  )}
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 pt-1 border-t border-slate-100">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Tersedia
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00529c]" />
                  Disetujui
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  Menunggu
                </span>
              </div>

              {/* Vertical Hourly Slots (07:00 - 23:00) */}
              {isLoading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Memuat jadwal ruangan...
                </div>
              ) : (
                <div className="space-y-1.5">
                  {HOURS.map((hour) => {
                    const startMin = hour * 60;
                    const endMin = (hour + 1) * 60;
                    const hourLabel = `${String(hour).padStart(2, '0')}:00`;
                    const nextLabel = `${String(hour + 1).padStart(2, '0')}:00`;

                    const overlapping = activeRoomBookingsForDate.filter((b) => {
                      const bs = timeToMinutes(b.start_time);
                      const be = timeToMinutes(b.end_time);
                      return bs !== null && be !== null && startMin < be && endMin > bs;
                    });

                    const isDisabled =
                      activeRoom.status === 'Perawatan' ||
                      activeRoom.status === 'Tidak Tersedia';

                    if (isDisabled) {
                      return (
                        <div
                          key={hour}
                          className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-100 border border-slate-200/70 text-xs"
                        >
                          <span className="font-mono font-bold text-slate-500">
                            {hourLabel} – {nextLabel}
                          </span>
                          <span className="text-[11px] font-bold text-slate-400">
                            {activeRoom.status}
                          </span>
                        </div>
                      );
                    }

                    if (overlapping.length > 0) {
                      const primary = overlapping[0];
                      const isApproved = primary.status === 'Disetujui';
                      return (
                        <div
                          key={hour}
                          className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs ${
                            isApproved
                              ? 'bg-[#00529c] text-white border-[#00529c]'
                              : 'bg-amber-50 text-amber-900 border-amber-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Clock size={13} className="shrink-0 opacity-80" />
                            <span className="font-mono font-bold shrink-0">
                              {hourLabel}
                            </span>
                            <span className="truncate font-semibold">
                              {primary.division || primary.borrower_name} — {primary.agenda}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              isApproved
                                ? 'bg-white/20 text-white'
                                : 'bg-amber-200/70 text-amber-900'
                            }`}
                          >
                            {primary.start_time}–{primary.end_time}
                          </span>
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={hour}
                        href={`/peminjaman?type=room&roomId=${encodeURIComponent(
                          activeRoom.id
                        )}&roomName=${encodeURIComponent(activeRoom.name)}`}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-50/70 hover:bg-emerald-100 border border-emerald-200/70 text-xs transition-colors"
                      >
                        <span className="font-mono font-bold text-slate-700">
                          {hourLabel} – {nextLabel}
                        </span>
                        <span className="text-[11px] font-bold text-emerald-700">
                          Tersedia
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <BottomNav items={navItems} />
    </div>
  );
}
