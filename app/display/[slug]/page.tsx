'use client';

import React, { useState, useEffect, useCallback, use } from 'react';
import Image from 'next/image';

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

function formatDivisionLabel(division?: string, borrowerName?: string): string {
  const cleanDiv = (division || '').trim();
  if (cleanDiv && cleanDiv !== '-') {
    if (cleanDiv.toLowerCase().startsWith('divisi')) return cleanDiv;
    return `Divisi ${cleanDiv}`;
  }
  return borrowerName || 'Unit Pelindo';
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function RoomDisplayPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [data, setData] = useState<DisplayPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clockText, setClockText] = useState('--.--');
  const [dateText, setDateText] = useState('');
  const [todayIso, setTodayIso] = useState('');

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

  // Live clock every second (24-hour HH.MM format + Indonesian date)
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const pad = (x: number) => String(x).padStart(2, '0');
      setClockText(`${pad(now.getHours())}.${pad(now.getMinutes())}`);
      setDateText(
        now.toLocaleDateString('id-ID', {
          weekday: 'long',
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        })
      );
      setTodayIso(getTodayIso());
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

  // Keep browser tab title synced with active room & meeting
  useEffect(() => {
    if (!room) return;
    if (activeBooking) {
      const titleAgenda =
        activeBooking.agenda?.trim() ||
        `Rapat ${formatDivisionLabel(activeBooking.division, activeBooking.borrower_name)}`;
      document.title = `${room.name} – ${titleAgenda}`;
    } else {
      document.title = `${room.name} – Tersedia`;
    }
  }, [room, activeBooking]);

  const activeTitle = activeBooking
    ? activeBooking.agenda?.trim() ||
      `Rapat ${formatDivisionLabel(activeBooking.division, activeBooking.borrower_name)}`
    : '';

  const nextToday =
    activeBooking && upcoming && todayIso && upcoming.start_date === todayIso
      ? upcoming
      : null;

  const isRoomUnavailable =
    room?.status === 'Perawatan' || room?.status === 'Tidak Tersedia';

  return (
    <div
      className="h-screen w-screen overflow-hidden relative flex flex-col select-none"
      style={{
        backgroundColor: '#f3f7fb',
        color: '#0b2a4a',
        fontFamily:
          '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif',
        padding: 'clamp(16px, 3vw, 40px)',
        paddingTop:
          'calc(clamp(16px, 3vw, 40px) + env(safe-area-inset-top, 0px))',
        paddingBottom:
          'calc(clamp(16px, 3vw, 40px) + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {/* ================= BLURRED BACKGROUND PHOTO ================= */}
      <div
        aria-hidden="true"
        className="fixed z-0 pointer-events-none"
        style={{
          inset: '-30px',
          background:
            "linear-gradient(#0b2a4a59, #0b2a4a59), url('/image/background.png') center / cover no-repeat",
          filter: 'blur(7px)',
        }}
      />

      {/* ================= TOP HEADER BAR ================= */}
      <header
        className="relative z-10 flex justify-between items-center gap-4 shrink-0"
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          padding: '12px 22px',
          boxShadow: '0 4px 0 #07467f40',
        }}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <Image
            src="/image/logo.png"
            alt="Pelindo"
            width={276}
            height={56}
            loading="eager"
            className="object-contain shrink-0 mix-blend-multiply"
            style={{
              height: 'clamp(34px, 6vw, 56px)',
              width: 'auto',
            }}
          />
          <span
            className="truncate"
            style={{
              borderLeft: '2px solid #b9cbdc',
              paddingLeft: '14px',
              fontWeight: 600,
              color: '#4b6580',
              fontSize: 'clamp(13px, 1.8vw, 20px)',
            }}
          >
            {room?.name || 'Ruang Rapat'}
          </span>
        </div>

        <div className="text-right shrink-0">
          <b
            className="block"
            style={{
              fontSize: 'clamp(28px, 5vw, 52px)',
              fontVariantNumeric: 'tabular-nums',
              lineHeight: 1,
              fontWeight: 700,
              color: '#0b2a4a',
            }}
          >
            {clockText}
          </b>
          <small
            className="block mt-1"
            style={{
              color: '#4b6580',
              fontSize: 'clamp(12px, 1.6vw, 16px)',
            }}
          >
            {dateText}
          </small>
        </div>
      </header>

      {/* ================= CENTER DISPLAY CONTENT ================= */}
      <main
        className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center text-center"
        style={{
          gap: 'clamp(16px, 3vw, 32px)',
        }}
      >
        {error ? (
          <>
            <div
              className="max-w-full"
              style={{
                background: 'linear-gradient(135deg, #4aa8e066, #7fd6e855)',
                WebkitBackdropFilter: 'blur(18px) saturate(140%)',
                backdropFilter: 'blur(18px) saturate(140%)',
                border: '1.5px solid #ffffff80',
                color: '#ffffff',
                borderRadius: '28px',
                padding: 'clamp(24px, 5vw, 56px) clamp(28px, 7vw, 90px)',
                boxShadow:
                  '0 12px 40px #0b2a4a40, inset 0 1px 0 #ffffff80',
                textShadow: '0 2px 8px #0b2a4a66',
              }}
            >
              <em
                className="inline-block not-italic uppercase font-semibold"
                style={{
                  fontSize: 'clamp(13px, 1.8vw, 20px)',
                  letterSpacing: '0.14em',
                  background: '#ffffff26',
                  borderRadius: '99px',
                  padding: '6px 16px',
                  marginBottom: '14px',
                }}
              >
                Perhatian
              </em>
              <h1
                style={{
                  fontSize: 'clamp(26px, 5vw, 56px)',
                  lineHeight: 1.1,
                  fontWeight: 800,
                }}
              >
                {error}
              </h1>
            </div>
            <div className="flex gap-3 flex-wrap justify-center">
              <div
                style={{
                  background: '#e3eef8',
                  border: '2px solid #c6d9ea',
                  borderRadius: '99px',
                  padding: '10px 22px',
                  fontWeight: 700,
                  fontSize: 'clamp(14px, 2vw, 22px)',
                  color: '#0b2a4a',
                }}
              >
                Cek URL: /display/barito atau /display/martapura
              </div>
            </div>
          </>
        ) : !data ? (
          <div
            className="max-w-full flex flex-col items-center gap-4"
            style={{
              background: 'linear-gradient(135deg, #4aa8e066, #7fd6e855)',
              WebkitBackdropFilter: 'blur(18px) saturate(140%)',
              backdropFilter: 'blur(18px) saturate(140%)',
              border: '1.5px solid #ffffff80',
              color: '#ffffff',
              borderRadius: '28px',
              padding: 'clamp(24px, 5vw, 48px) clamp(28px, 7vw, 72px)',
              boxShadow: '0 12px 40px #0b2a4a40, inset 0 1px 0 #ffffff80',
              textShadow: '0 2px 8px #0b2a4a66',
            }}
          >
            <div className="w-10 h-10 border-4 border-white/80 border-t-transparent rounded-full animate-spin" />
            <p className="text-lg sm:text-2xl font-bold">
              Memuat status ruangan...
            </p>
          </div>
        ) : activeBooking ? (
          /* ================= STATE: SEDANG / SEGERA DIGUNAKAN ================= */
          <>
            <div
              className="max-w-full"
              style={{
                background: 'linear-gradient(135deg, #4aa8e066, #7fd6e855)',
                WebkitBackdropFilter: 'blur(18px) saturate(140%)',
                backdropFilter: 'blur(18px) saturate(140%)',
                border: '1.5px solid #ffffff80',
                color: '#ffffff',
                borderRadius: '28px',
                padding: 'clamp(24px, 5vw, 56px) clamp(28px, 7vw, 90px)',
                boxShadow:
                  '0 12px 40px #0b2a4a40, inset 0 1px 0 #ffffff80',
                textShadow: '0 2px 8px #0b2a4a66',
              }}
            >
              <em
                className="inline-block not-italic uppercase font-semibold"
                style={{
                  fontSize: 'clamp(13px, 1.8vw, 20px)',
                  letterSpacing: '0.14em',
                  background: '#ffffff26',
                  borderRadius: '99px',
                  padding: '6px 16px',
                  marginBottom: '14px',
                }}
              >
                {activeBooking.isStartingSoon
                  ? 'Segera Digunakan'
                  : 'Sedang Digunakan'}
              </em>
              <h1
                className="break-words"
                style={{
                  fontSize: 'clamp(32px, 7vw, 84px)',
                  lineHeight: 1.05,
                  fontWeight: 800,
                }}
              >
                {activeTitle}
              </h1>
            </div>

            <div className="flex gap-3 flex-wrap justify-center">
              <div
                style={{
                  background: '#e3eef8',
                  border: '2px solid #c6d9ea',
                  borderRadius: '99px',
                  padding: '10px 22px',
                  fontWeight: 700,
                  fontSize: 'clamp(16px, 2.4vw, 28px)',
                  color: '#0b2a4a',
                }}
              >
                {formatDivisionLabel(
                  activeBooking.division,
                  activeBooking.borrower_name
                )}
              </div>
              <div
                style={{
                  background: '#e3eef8',
                  border: '2px solid #c6d9ea',
                  borderRadius: '99px',
                  padding: '10px 22px',
                  fontWeight: 700,
                  fontSize: 'clamp(16px, 2.4vw, 28px)',
                  color: '#0b2a4a',
                }}
              >
                {activeBooking.start_time} – {activeBooking.end_time}
              </div>
            </div>

            {nextToday && (
              <div
                style={{
                  background: 'rgba(11, 42, 74, 0.48)',
                  WebkitBackdropFilter: 'blur(10px)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255, 255, 255, 0.38)',
                  borderRadius: '99px',
                  padding: '7px 20px',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: 'clamp(13px, 1.7vw, 20px)',
                  textShadow: '0 1px 4px rgba(0, 0, 0, 0.4)',
                }}
              >
                Selanjutnya: {nextToday.start_time} – {nextToday.end_time} (
                {formatDivisionLabel(
                  nextToday.division,
                  nextToday.borrower_name
                )}
                )
              </div>
            )}

            <div
              className="italic font-semibold text-white"
              style={{
                textShadow: '0 2px 6px #00000088',
                fontSize: 'clamp(16px, 2.2vw, 26px)',
              }}
            >
              Terima Kasih
            </div>
          </>
        ) : (
          /* ================= STATE: TERSEDIA / STANDBY ================= */
          <>
            <div
              className="max-w-full"
              style={{
                background: 'linear-gradient(135deg, #4aa8e066, #7fd6e855)',
                WebkitBackdropFilter: 'blur(18px) saturate(140%)',
                backdropFilter: 'blur(18px) saturate(140%)',
                border: '1.5px solid #ffffff80',
                color: '#ffffff',
                borderRadius: '28px',
                padding: 'clamp(24px, 5vw, 56px) clamp(28px, 7vw, 90px)',
                boxShadow:
                  '0 12px 40px #0b2a4a40, inset 0 1px 0 #ffffff80',
                textShadow: '0 2px 8px #0b2a4a66',
              }}
            >
              <em
                className="inline-block not-italic uppercase font-semibold"
                style={{
                  fontSize: 'clamp(13px, 1.8vw, 20px)',
                  letterSpacing: '0.14em',
                  background: '#ffffff26',
                  borderRadius: '99px',
                  padding: '6px 16px',
                  marginBottom: '14px',
                }}
              >
                {isRoomUnavailable ? 'Status Ruangan' : 'Tersedia'}
              </em>
              <h1
                className="break-words"
                style={{
                  fontSize: 'clamp(32px, 7vw, 84px)',
                  lineHeight: 1.05,
                  fontWeight: 800,
                }}
              >
                {isRoomUnavailable
                  ? `Ruangan ${room?.status}`
                  : 'Ruang Rapat Tersedia'}
              </h1>
            </div>

            <div className="flex gap-3 flex-wrap justify-center">
              {isRoomUnavailable ? (
                <div
                  style={{
                    background: '#e3eef8',
                    border: '2px solid #c6d9ea',
                    borderRadius: '99px',
                    padding: '10px 22px',
                    fontWeight: 700,
                    fontSize: 'clamp(16px, 2.4vw, 28px)',
                    color: '#0b2a4a',
                  }}
                >
                  Sementara Tidak Dapat Digunakan
                </div>
              ) : upcoming ? (
                <>
                  <div
                    style={{
                      background: '#e3eef8',
                      border: '2px solid #c6d9ea',
                      borderRadius: '99px',
                      padding: '10px 22px',
                      fontWeight: 700,
                      fontSize: 'clamp(16px, 2.4vw, 28px)',
                      color: '#0b2a4a',
                    }}
                  >
                    Berikutnya:{' '}
                    {formatDivisionLabel(
                      upcoming.division,
                      upcoming.borrower_name
                    )}
                  </div>
                  <div
                    style={{
                      background: '#e3eef8',
                      border: '2px solid #c6d9ea',
                      borderRadius: '99px',
                      padding: '10px 22px',
                      fontWeight: 700,
                      fontSize: 'clamp(16px, 2.4vw, 28px)',
                      color: '#0b2a4a',
                    }}
                  >
                    {todayIso && upcoming.start_date !== todayIso
                      ? `${upcoming.start_date} • `
                      : ''}
                    {upcoming.start_time} – {upcoming.end_time}
                  </div>
                </>
              ) : (
                <div
                  style={{
                    background: '#e3eef8',
                    border: '2px solid #c6d9ea',
                    borderRadius: '99px',
                    padding: '10px 22px',
                    fontWeight: 700,
                    fontSize: 'clamp(16px, 2.4vw, 28px)',
                    color: '#0b2a4a',
                  }}
                >
                  Siap Digunakan
                </div>
              )}
            </div>

            <div
              className="italic font-semibold text-white"
              style={{
                textShadow: '0 2px 6px #00000088',
                fontSize: 'clamp(16px, 2.2vw, 26px)',
              }}
            >
              Terima Kasih
            </div>
          </>
        )}
      </main>
    </div>
  );
}
