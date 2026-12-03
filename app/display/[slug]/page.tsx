'use client';

import React, { useState, useEffect, useCallback, use } from 'react';
import Image from 'next/image';
import { Clock, CalendarDays, CheckCircle2, MapPin } from 'lucide-react';

interface DisplayRoom {
  id: string;
  name: string;
  location: string;
  capacity: number;
  status: string;
  permanentSlug: string;
}

interface DisplayBooking {
  id: string;
  borrower_name: string;
  division?: string;
  start_date: string;
  start_time: string;
  end_date?: string;
  end_time: string;
  agenda: string;
  participants?: number;
  status: string;
  isStartingSoon?: boolean;
}

interface DisplayPayload {
  room: DisplayRoom;
  activeBooking: DisplayBooking | null;
  upcomingBookings: DisplayBooking[];
  displayMode: string;
  leadTimeMinutes: number;
  serverTime: string;
}

// Custom 3-person group icon matching the signage layout
function GroupPeopleIcon() {
  return (
    <svg
      className="w-12 h-12 sm:w-16 sm:h-16 lg:w-20 lg:h-20 text-[#00305e] shrink-0"
      viewBox="0 0 64 48"
      fill="currentColor"
      aria-hidden="true"
    >
      {/* Center person */}
      <circle cx="32" cy="13" r="8" />
      <path d="M18 44v-4c0-7.73 6.27-14 14-14s14 6.27 14 14v4H18z" />
      {/* Left person */}
      <circle cx="13" cy="19" r="6" />
      <path d="M3 44v-3c0-5.52 4.48-10 10-10 2.1 0 4.05.65 5.66 1.75A17.85 17.85 0 0014 44H3z" />
      {/* Right person */}
      <circle cx="51" cy="19" r="6" />
      <path d="M61 44v-3c0-5.52-4.48-10-10-10-2.1 0-4.05.65-5.66 1.75A17.85 17.85 0 0150 44h11z" />
    </svg>
  );
}

function formatDivisionLabel(division?: string, borrowerName?: string): string {
  const cleanDiv = (division || '').trim();
  if (cleanDiv && cleanDiv !== '-') {
    if (cleanDiv.toLowerCase().startsWith('divisi')) return cleanDiv;
    return `Divisi ${cleanDiv}`;
  }
  return borrowerName || 'Unit Pelindo';
}

export default function RoomDisplayPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [data, setData] = useState<DisplayPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clockText, setClockText] = useState('');
  const [dateText, setDateText] = useState('');

  const fetchDisplay = useCallback(async () => {
    try {
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const res = await fetch(`/api/display/${encodeURIComponent(slug)}${search}`, {
        cache: 'no-store',
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        setError(json.error || 'Ruangan tidak ditemukan');
        return;
      }
      setError(null);
      setData(json as DisplayPayload);
    } catch {
      setError('Gagal terhubung ke server display');
    }
  }, [slug]);

  // Poll every 5 seconds for real-time monitor updates
  useEffect(() => {
    const startTimer = setTimeout(() => {
      void fetchDisplay();
    }, 0);
    const poll = setInterval(() => {
      void fetchDisplay();
    }, 5000);
    return () => {
      clearTimeout(startTimer);
      clearInterval(poll);
    };
  }, [fetchDisplay]);

  // Live clock every second
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
      setDateText(
        now.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })
      );
    };
    const t = setTimeout(updateClock, 0);
    const interval = setInterval(updateClock, 1000);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
    };
  }, []);

  const activeBooking = data?.activeBooking ?? null;
  const upcoming = data?.upcomingBookings?.[0] ?? null;
  const room = data?.room ?? null;

  return (
    <div className="h-screen w-screen bg-white text-[#00305e] font-sans relative overflow-hidden flex flex-col justify-between select-none">
      {/* ================= TOP HEADER BAR ================= */}
      <header className="relative z-20 w-full px-6 sm:px-10 lg:px-14 pt-5 sm:pt-7 flex flex-wrap items-center justify-between gap-4 shrink-0">
        {/* Pelindo Logo + Room Name */}
        <div className="flex items-center gap-4 sm:gap-5">
          <div className="relative h-9 sm:h-12 lg:h-14 w-36 sm:w-48 lg:w-56 shrink-0">
            <Image
              src="/image/logo.png"
              alt="Logo Pelindo"
              fill
              sizes="(max-width: 640px) 144px, (max-width: 1024px) 192px, 224px"
              loading="eager"
              className="object-contain object-left"
            />
          </div>

          {room && (
            <div className="hidden sm:flex flex-col border-l-2 border-[#29b6e6]/60 pl-4">
              <span className="text-sm lg:text-lg font-extrabold text-[#00529c] leading-tight">
                {room.name}
              </span>
              {room.location && (
                <span className="text-xs lg:text-sm font-medium text-slate-500 flex items-center gap-1">
                  <MapPin size={13} className="text-[#29b6e6]" />
                  {room.location}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Live Clock */}
        <div className="ml-auto text-right">
          <p className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-[#00305e] font-mono leading-none">
            {clockText || '--:--'}
          </p>
          <p className="text-[11px] sm:text-xs lg:text-sm font-semibold text-slate-500 mt-0.5">
            {dateText}
          </p>
        </div>
      </header>

      {/* Mobile Room Name Pill */}
      {room && (
        <div className="sm:hidden relative z-20 px-6 pt-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#00529c] bg-sky-50 border border-sky-200 px-3 py-1 rounded-full">
            {room.name}
          </span>
        </div>
      )}

      {/* ================= CENTER SIGNAGE CONTENT ================= */}
      <main className="relative z-20 flex-1 min-h-0 flex flex-col items-center justify-center px-5 sm:px-10 lg:px-16 py-4 text-center">
        {error ? (
          <div className="max-w-lg bg-red-50 border border-red-200 rounded-3xl p-8 space-y-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-red-700">{error}</h1>
            <p className="text-sm text-red-600">
              Pastikan URL ruangan rapat sudah benar (contoh: <code>/display/barito</code> atau <code>/display/martapura</code>).
            </p>
          </div>
        ) : !data ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-[#00529c] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-bold text-slate-400">Memuat status ruangan...</p>
          </div>
        ) : activeBooking ? (
          /* ================= STATE: SEDANG DIGUNAKAN ================= */
          <div className="w-full max-w-6xl flex flex-col items-center space-y-6 sm:space-y-8">
            {/* Hero Rounded Pill Banner — Pelindo Cyan + Deep Pelindo Navy */}
            <div className="w-full bg-gradient-to-r from-[#24b6e8] via-[#34c3f2] to-[#24b6e8] rounded-[2rem] sm:rounded-[2.5rem] px-6 sm:px-12 py-6 sm:py-8 lg:py-10 shadow-xl shadow-sky-500/20 border-2 border-[#7ad8f7]">
              <h1 className="text-2xl sm:text-4xl md:text-5xl xl:text-6xl font-black tracking-tight text-[#002855] leading-tight">
                {activeBooking.isStartingSoon
                  ? 'Ruang Rapat Segera Digunakan'
                  : 'Ruang Rapat Sedang Digunakan'}
              </h1>
            </div>

            {/* Borrower / Division Row */}
            <div className="flex flex-col items-center space-y-3 sm:space-y-4">
              <div className="flex items-center justify-center gap-4 sm:gap-6 flex-wrap">
                <GroupPeopleIcon />
                <p className="text-2xl sm:text-4xl lg:text-5xl font-extrabold text-[#00305e] tracking-tight">
                  Oleh : {formatDivisionLabel(activeBooking.division, activeBooking.borrower_name)}
                </p>
              </div>

              {/* Meeting Time & Agenda Pill */}
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-1">
                <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#eaf6fc] border border-[#b9e5f8] text-[#00529c] text-xs sm:text-base lg:text-lg font-bold">
                  <Clock size={18} className="text-[#0068b5]" />
                  {activeBooking.start_time} – {activeBooking.end_time}
                </span>
                {activeBooking.agenda && (
                  <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-base lg:text-lg font-semibold max-w-xl truncate">
                    {activeBooking.agenda}
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ================= STATE: TERSEDIA / STANDBY ================= */
          <div className="w-full max-w-6xl flex flex-col items-center space-y-6 sm:space-y-8">
            <div className="w-full bg-gradient-to-r from-[#00529c] via-[#0068b5] to-[#0284c7] rounded-[2rem] sm:rounded-[2.5rem] px-6 sm:px-12 py-6 sm:py-8 lg:py-10 shadow-xl shadow-blue-900/15">
              <h1 className="text-2xl sm:text-4xl md:text-5xl xl:text-6xl font-black tracking-tight text-white leading-tight">
                {room?.status === 'Perawatan' || room?.status === 'Tidak Tersedia'
                  ? `Ruangan ${room.status}`
                  : 'Ruang Rapat Tersedia'}
              </h1>
            </div>

            <div className="space-y-3">
              <div className="inline-flex items-center gap-2.5 text-lg sm:text-2xl lg:text-3xl font-bold text-[#00305e]">
                <CheckCircle2 className="w-7 h-7 sm:w-9 sm:h-9 text-emerald-500 shrink-0" />
                <span>{room?.name}</span>
              </div>

              {upcoming ? (
                <div className="inline-flex flex-wrap items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-[#eaf6fc] border border-[#b9e5f8] text-[#00529c] text-xs sm:text-base lg:text-lg font-bold">
                  <CalendarDays size={18} />
                  <span>
                    Jadwal Berikutnya: {upcoming.start_date} ({upcoming.start_time} – {upcoming.end_time}) •{' '}
                    {formatDivisionLabel(upcoming.division, upcoming.borrower_name)}
                  </span>
                </div>
              ) : (
                <p className="text-sm sm:text-lg text-slate-500 font-medium">
                  Belum ada jadwal rapat yang sedang berlangsung saat ini.
                </p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ================= BOTTOM DECORATIVE PELINDO WAVE RIBBONS ================= */}
      <div className="relative z-10 w-full h-20 sm:h-24 lg:h-28 shrink-0 pointer-events-none">
        {/* Left Wave Ribbon */}
        <svg
          className="absolute bottom-0 left-0 w-[55%] max-w-3xl h-full"
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M0,25 C160,95 340,140 580,180 L0,180 Z" fill="#003b73" />
          <path d="M0,55 C140,115 300,152 500,180 L0,180 Z" fill="#0068b5" />
          <path d="M0,15 C155,82 325,132 545,180 L585,180 C355,128 175,78 0,0 Z" fill="#29b6e6" />
        </svg>

        {/* Right Wave Ribbon */}
        <svg
          className="absolute bottom-0 right-0 w-[45%] max-w-2xl h-full"
          viewBox="0 0 500 180"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path d="M500,15 C370,45 270,105 160,180 L500,180 Z" fill="#29b6e6" />
          <path d="M500,48 C390,78 300,125 220,180 L500,180 Z" fill="#0068b5" />
          <path d="M500,82 C415,108 345,142 285,180 L500,180 Z" fill="#00305e" />
        </svg>
      </div>
    </div>
  );
}
