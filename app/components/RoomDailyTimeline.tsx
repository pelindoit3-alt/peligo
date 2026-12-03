'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { CalendarDays, Clock } from 'lucide-react';
import { RoomData } from '../data/rooms';

export interface TimelineRoomBooking {
  id: string;
  room_id?: string | null;
  room_name: string;
  borrower_name: string;
  division?: string;
  start_date: string;
  start_time: string;
  end_date?: string;
  end_time: string;
  agenda: string;
  status: string;
}

interface RoomDailyTimelineProps {
  rooms: RoomData[];
  bookings: TimelineRoomBooking[];
  todayIso: string;
}

const START_HOUR = 7;
const END_HOUR = 23;
const TOTAL_HALF_HOURS = (END_HOUR - START_HOUR) * 2; // 32 slots (07:00 .. 22:30)
const HOURS = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);

function timeToMinutes(t?: string): number | null {
  if (!t || !t.includes(':')) return null;
  const [hStr, mStr] = t.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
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

export default function RoomDailyTimeline({
  rooms,
  bookings,
  todayIso,
}: RoomDailyTimelineProps) {
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const tomorrowIso = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);

  const activeBookingsForDate = useMemo(
    () =>
      bookings
        .filter(
          (b) =>
            b.start_date === selectedDate &&
            (b.status === 'Disetujui' || b.status === 'Menunggu')
        )
        .sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [bookings, selectedDate]
  );

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-4 sm:p-5 space-y-4">
      {/* Header + Date Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-blue-600">
            <CalendarDays size={16} />
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Jadwal Harian Ruangan (07:00 – 23:00 WITA)
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Cek slot kosong Barito & Martapura sebelum mengisi formulir booking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate(todayIso)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
              selectedDate === todayIso
                ? 'bg-[#00529c] text-white border-[#00529c]'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(tomorrowIso)}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
              selectedDate === tomorrowIso
                ? 'bg-[#00529c] text-white border-[#00529c]'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Besok
          </button>
          <input
            type="date"
            aria-label="Pilih tanggal jadwal ruangan"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-bold text-slate-700 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-300" />
          Tersedia
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-[#00529c]" />
          Disetujui / Terisi
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-400" />
          Menunggu Persetujuan
        </span>
      </div>

      {/* Scrollable Timeline Grid */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[680px] space-y-3">
          {/* Hour Scale Header */}
          <div className="grid grid-cols-[155px_1fr] items-center gap-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Ruangan
            </div>
            <div
              className="grid text-[10px] font-mono font-bold text-slate-400"
              style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}
            >
              {HOURS.map((h) => (
                <div key={h} className="text-left pl-0.5">
                  {String(h).padStart(2, '0')}
                </div>
              ))}
            </div>
          </div>

          {/* Room Rows */}
          {rooms.map((room) => {
            const roomDayBookings = activeBookingsForDate.filter(
              (b) =>
                b.room_id === room.id ||
                b.room_name?.toLowerCase() === room.name.toLowerCase()
            );
            const isDisabled =
              room.status === 'Perawatan' || room.status === 'Tidak Tersedia';

            return (
              <div
                key={room.id}
                className="rounded-2xl border border-slate-100 bg-slate-50/60 p-2.5 space-y-2"
              >
                <div className="grid grid-cols-[155px_1fr] items-center gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-800 truncate">
                      {room.name}
                    </p>
                    <p className="text-[10px] font-semibold text-slate-400">
                      {isDisabled
                        ? room.status
                        : roomDayBookings.length === 0
                        ? 'Kosong seharian'
                        : `${roomDayBookings.length} jadwal terisi`}
                    </p>
                  </div>

                  {/* 32 Half-Hour Slots (07:00 - 23:00) */}
                  <div
                    className="grid gap-[2px] bg-slate-200/70 p-[2px] rounded-xl overflow-hidden"
                    style={{
                      gridTemplateColumns: `repeat(${TOTAL_HALF_HOURS}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: TOTAL_HALF_HOURS }, (_, idx) => {
                      const slotStartMin = START_HOUR * 60 + idx * 30;
                      const slotEndMin = slotStartMin + 30;
                      const slotStartLabel = `${String(
                        Math.floor(slotStartMin / 60)
                      ).padStart(2, '0')}:${String(slotStartMin % 60).padStart(
                        2,
                        '0'
                      )}`;
                      const slotEndLabel = `${String(
                        Math.floor(slotEndMin / 60)
                      ).padStart(2, '0')}:${String(slotEndMin % 60).padStart(
                        2,
                        '0'
                      )}`;

                      const matchedBooking = roomDayBookings.find((b) => {
                        const bStart = timeToMinutes(b.start_time);
                        const bEnd = timeToMinutes(b.end_time);
                        if (bStart === null || bEnd === null) return false;
                        return slotStartMin < bEnd && slotEndMin > bStart;
                      });

                      if (isDisabled) {
                        return (
                          <div
                            key={idx}
                            title={`${room.name}: ${room.status}`}
                            className="h-7 bg-slate-200"
                          />
                        );
                      }

                      if (matchedBooking) {
                        const isApproved = matchedBooking.status === 'Disetujui';
                        return (
                          <div
                            key={idx}
                            title={`${matchedBooking.start_time}–${matchedBooking.end_time} • ${
                              matchedBooking.division || matchedBooking.borrower_name
                            } (${matchedBooking.status}) — ${matchedBooking.agenda}`}
                            className={`h-7 transition-colors ${
                              isApproved ? 'bg-[#00529c]' : 'bg-amber-400'
                            }`}
                          />
                        );
                      }

                      return (
                        <Link
                          key={idx}
                          href={`/peminjaman?type=room&roomId=${encodeURIComponent(
                            room.id
                          )}&roomName=${encodeURIComponent(room.name)}`}
                          title={`${slotStartLabel}–${slotEndLabel} Tersedia — klik untuk booking ${room.name}`}
                          className="h-7 bg-emerald-50 hover:bg-emerald-200 transition-colors block"
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Compact Booked Pills Below Timeline */}
                {roomDayBookings.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-0 sm:pl-[167px]">
                    {roomDayBookings.map((b) => (
                      <span
                        key={b.id}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                          b.status === 'Disetujui'
                            ? 'bg-blue-50 text-[#00529c] border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        <Clock size={10} />
                        <span className="font-mono">
                          {b.start_time}–{b.end_time}
                        </span>
                        <span>• {b.division || b.borrower_name}</span>
                        {b.status === 'Menunggu' && (
                          <span className="opacity-75">(Menunggu)</span>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
