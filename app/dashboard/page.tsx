'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Car,
  DoorOpen,
  Home,
  History,
  LogOut,
  MapPin,
  Clock,
  Fuel,
  Settings2,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  CalendarDays,
} from 'lucide-react';
import { INITIAL_CARS, CarData } from '../data/cars';
import { INITIAL_ROOMS, RoomData } from '../data/rooms';
import { getSession, clearSession, SessionUser } from '../lib/auth';
import BottomNav, { BottomNavItem } from '../components/BottomNav';

interface CarBookingRecord {
  id: string;
  user_id?: string | null;
  borrower_name: string;
  division?: string;
  car_id?: string | null;
  car_name: string;
  plate_number: string;
  start_date: string;
  start_time?: string;
  end_date?: string;
  end_time?: string;
  status: string;
}

interface RoomBookingRecord {
  id: string;
  user_id?: string | null;
  borrower_name: string;
  division?: string;
  room_id?: string | null;
  room_name: string;
  start_date: string;
  start_time: string;
  end_date: string;
  end_time: string;
  agenda: string;
  participants?: number;
  status: string;
}

interface ApiCarRow {
  id: string;
  name: string;
  plate_number: string;
  image?: string;
  type?: string;
  transmission?: string;
  fuel?: string;
  status?: string;
}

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

function parseDateTime(dateStr?: string, timeStr: string = '17:00'): Date | null {
  if (!dateStr || dateStr === '-') return null;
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

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState<'mobil' | 'ruangan'>('mobil');
  const [cars, setCars] = useState<CarData[]>(INITIAL_CARS);
  const [rooms, setRooms] = useState<RoomData[]>(INITIAL_ROOMS);
  const [carBookings, setCarBookings] = useState<CarBookingRecord[]>([]);
  const [roomBookings, setRoomBookings] = useState<RoomBookingRecord[]>([]);
  const [session, setSession] = useState<SessionUser | null>(null);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fetchDashboardData = useCallback(async () => {
    try {
      setNowMs(Date.now());
      const userSession = getSession();
      setSession(userSession);

      const [carsRes, peminjamanRes, roomsRes, roomBookingsRes] = await Promise.all([
        fetch('/api/cars'),
        fetch('/api/peminjaman'),
        fetch('/api/rooms'),
        fetch('/api/room-bookings'),
      ]);

      const [carsJson, peminjamanJson, roomsJson, roomBookingsJson] = await Promise.all([
        carsRes.json(),
        peminjamanRes.json(),
        roomsRes.json(),
        roomBookingsRes.json(),
      ]);

      if (Array.isArray(carsJson.cars) && carsJson.cars.length > 0) {
        const mappedCars: CarData[] = (carsJson.cars as ApiCarRow[]).map((c) => ({
          id: c.id,
          name: c.name,
          plateNumber: c.plate_number,
          image:
            c.image ||
            (c.plate_number?.includes('1152')
              ? '/image/DA 1152 NF.png'
              : c.plate_number?.includes('1153')
              ? '/image/DA 1153 NF.png'
              : '/image/DA 1150 NF.png'),
          type: c.type || 'SUV',
          transmission: c.transmission || 'Automatic',
          fuel: c.fuel || 'Bensin',
          status: c.status || 'Tersedia',
        }));
        setCars(mappedCars);
      }

      if (Array.isArray(peminjamanJson.peminjaman)) {
        setCarBookings(peminjamanJson.peminjaman as CarBookingRecord[]);
      }

      if (Array.isArray(roomsJson.rooms) && roomsJson.rooms.length > 0) {
        const mappedRooms: RoomData[] = (roomsJson.rooms as ApiRoomRow[]).map((r) => ({
          id: r.id,
          name: r.name,
          location: r.location || '',
          capacity: Number(r.capacity) || 10,
          facilities: r.facilities || '-',
          image: r.image || '/image/ruang-rapat-1.svg',
          status: r.status || 'Tersedia',
          displayOrder: r.display_order,
        }));
        setRooms(mappedRooms);
      }

      if (Array.isArray(roomBookingsJson.bookings)) {
        setRoomBookings(roomBookingsJson.bookings as RoomBookingRecord[]);
      }
    } catch (e) {
      console.error('Failed to load dashboard data:', e);
    } finally {
      setIsDataLoaded(true);
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void fetchDashboardData();
    }, 0);

    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void fetchDashboardData();
      }
    }, 30000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [fetchDashboardData]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleFinishCarLoan = async (peminjamanId: string, carName: string) => {
    if (!confirm(`Selesaikan peminjaman mobil ${carName}?`)) return;
    try {
      const res = await fetch(`/api/peminjaman/${peminjamanId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Selesai' }),
      });
      if (res.ok) {
        showToast(`Peminjaman mobil ${carName} telah diselesaikan!`);
        await fetchDashboardData();
      } else {
        alert('Gagal menyelesaikan peminjaman mobil.');
      }
    } catch (e) {
      console.error('Error completing car loan:', e);
    }
  };

  const handleFinishRoomBooking = async (bookingId: string, roomName: string) => {
    if (!confirm(`Selesaikan penggunaan ${roomName}?`)) return;
    try {
      const res = await fetch(`/api/room-bookings/${bookingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Selesai' }),
      });
      if (res.ok) {
        showToast(`Penggunaan ${roomName} telah diselesaikan!`);
        await fetchDashboardData();
      } else {
        alert('Gagal menyelesaikan peminjaman ruangan.');
      }
    } catch (e) {
      console.error('Error completing room booking:', e);
    }
  };

  const isOwnedByMe = (userId?: string | null, division?: string, borrowerName?: string) => {
    if (!session) return false;
    return Boolean(
      (userId && session.id && userId === session.id) ||
        (session.division && division && session.division.toLowerCase() === division.toLowerCase()) ||
        (session.username && division && session.username.toLowerCase() === division.toLowerCase()) ||
        (session.name && borrowerName && session.name.toLowerCase() === borrowerName.toLowerCase())
    );
  };

  // Expiring car loans within 30 minutes
  const expiringLoans = carBookings.filter((p) => {
    if (!nowMs || (p.status !== 'Menunggu' && p.status !== 'Disetujui')) return false;
    const endDateTime = parseDateTime(p.end_date, p.end_time);
    if (!endDateTime) return false;
    const diffMins = Math.floor((endDateTime.getTime() - nowMs) / (1000 * 60));
    return diffMins >= 0 && diffMins <= 30;
  });

  // Quick availability counters
  const availableCarsCount = cars.filter((car) => {
    const activeLoan = carBookings.find(
      (p) =>
        (p.car_id === car.id || p.plate_number?.toLowerCase() === car.plateNumber.toLowerCase()) &&
        (p.status === 'Menunggu' || p.status === 'Disetujui')
    );
    return !activeLoan && car.status !== 'Perawatan' && car.status !== 'Tidak Tersedia';
  }).length;

  const availableRoomsCount = rooms.filter(
    (room) => room.status !== 'Perawatan' && room.status !== 'Tidak Tersedia'
  ).length;

  const todayIso = getTodayIso();

  const navItems: BottomNavItem[] = [
    {
      id: 'home',
      label: 'Beranda',
      icon: <Home size={19} />,
      active: true,
      onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
    },
    {
      id: 'jadwal',
      label: 'Jadwal',
      icon: <CalendarDays size={19} />,
      onClick: () => router.push('/jadwal'),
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
    <div className="min-h-screen bg-[#eaf4fd] text-slate-900 font-sans pb-28">
      {/* 30-Minute Expiration Warning Alert */}
      {expiringLoans.length > 0 && (
        <div className="bg-amber-500 text-white px-4 py-2.5 shadow-sm text-xs font-semibold flex items-center justify-center gap-2 text-center">
          <AlertTriangle size={15} className="shrink-0" />
          <span>
            Masa pinjam {expiringLoans.map((l) => `${l.car_name} (${l.plate_number})`).join(', ')} tersisa &lt; 30 menit.
          </span>
        </div>
      )}

      {/* Floating Toast */}
      {toastMessage && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={17} className="shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#eaf4fd]/90 backdrop-blur-md border-b border-blue-200/50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold tracking-wider text-blue-600 uppercase">
                PLORA • Pelindo
              </p>
              <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-snug">
                Peminjaman Fasilitas
              </h1>
            </div>

            {session && (
              <div className="flex items-center gap-2 bg-white/90 border border-slate-200/80 rounded-2xl px-3 py-1.5 shadow-2xs">
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {(session.name || session.username || 'S').charAt(0).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-bold text-slate-800 max-w-[140px] truncate">{session.name}</p>
                  <p className="text-[10px] text-slate-500">{session.division || session.role}</p>
                </div>
              </div>
            )}
          </div>

          {/* Mobile-Friendly Segmented Switcher */}
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setActiveCategory('mobil')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeCategory === 'mobil'
                  ? 'bg-[#00529c] text-white shadow-md shadow-blue-900/15'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Car size={17} />
              <span>Mobil Dinas</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeCategory === 'mobil' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
                }`}
              >
                {availableCarsCount}/{cars.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveCategory('ruangan')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeCategory === 'ruangan'
                  ? 'bg-[#00529c] text-white shadow-md shadow-blue-900/15'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <DoorOpen size={17} />
              <span>Ruangan Rapat</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  activeCategory === 'ruangan' ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
                }`}
              >
                {availableRoomsCount}/{rooms.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* ================= MOBIL DINAS TAB ================= */}
        {activeCategory === 'mobil' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Pilih kendaraan dinas yang tersedia untuk mengajukan peminjaman.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {cars.map((car, index) => {
                const activeLoan = carBookings.find(
                  (p) =>
                    (p.car_id === car.id || p.plate_number?.toLowerCase() === car.plateNumber.toLowerCase()) &&
                    (p.status === 'Menunggu' || p.status === 'Disetujui')
                );
                const borrowedByMe = Boolean(
                  activeLoan && isOwnedByMe(activeLoan.user_id, activeLoan.division, activeLoan.borrower_name)
                );
                const isMaintOrDisabled = car.status === 'Perawatan' || car.status === 'Tidak Tersedia';
                const isAvailable = !activeLoan && !isMaintOrDisabled;

                return (
                  <article
                    key={car.id}
                    className="bg-white rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col"
                  >
                    {/* Car Image Area */}
                    <div className="relative bg-gradient-to-b from-[#f3f9ff] to-white px-5 pt-5 pb-3">
                      <div className="absolute top-3.5 right-3.5 z-10">
                        {!isDataLoaded ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-400 text-[10px] font-bold">
                            Memuat...
                          </span>
                        ) : isAvailable ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            Tersedia
                          </span>
                        ) : borrowedByMe ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold">
                            <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                            Sedang Anda Pinjam
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-50 text-red-600 border border-red-200 text-[11px] font-bold">
                            <span className="w-2 h-2 rounded-full bg-red-500" />
                            {activeLoan?.division ? `Dipakai (${activeLoan.division})` : car.status}
                          </span>
                        )}
                      </div>

                      <div className="relative w-full aspect-[16/10] mt-3">
                        <Image
                          src={car.image}
                          alt={`${car.name} ${car.plateNumber}`}
                          fill
                          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 33vw"
                          loading={index === 0 ? 'eager' : 'lazy'}
                          unoptimized={car.image.startsWith('data:') || car.image.endsWith('.svg')}
                          className="object-contain drop-shadow-lg"
                        />
                      </div>
                    </div>

                    {/* Car Body */}
                    <div className="p-5 pt-3 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <div>
                          <span className="inline-block font-mono text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-100 px-2.5 py-0.5 rounded-lg mb-1.5">
                            {car.plateNumber}
                          </span>
                          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                            {car.name}
                          </h2>
                        </div>

                        {/* Compact Spec Pills */}
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <div className="bg-slate-50 rounded-xl p-2 text-center border border-slate-100">
                            <Car size={14} className="text-blue-600 mx-auto mb-0.5" />
                            <p className="text-[10px] text-slate-400">Jenis</p>
                            <p className="text-[11px] font-bold text-slate-800 truncate">{car.type}</p>
                          </div>
                          <div className="bg-slate-50 rounded-xl p-2 text-center border border-slate-100">
                            <Settings2 size={14} className="text-blue-600 mx-auto mb-0.5" />
                            <p className="text-[10px] text-slate-400">Transmisi</p>
                            <p className="text-[11px] font-bold text-slate-800 truncate">{car.transmission}</p>
                          </div>
                          <div className="bg-slate-50 rounded-xl p-2 text-center border border-slate-100">
                            <Fuel size={14} className="text-blue-600 mx-auto mb-0.5" />
                            <p className="text-[10px] text-slate-400">BBM</p>
                            <p className="text-[11px] font-bold text-slate-800 truncate">{car.fuel}</p>
                          </div>
                        </div>
                      </div>

                      {/* Action Button */}
                      <div className="pt-1">
                        {!isDataLoaded ? (
                          <div className="w-full py-3 rounded-xl bg-slate-100 text-slate-400 text-xs font-bold text-center animate-pulse">
                            Memeriksa status...
                          </div>
                        ) : isAvailable ? (
                          <Link
                            href={`/peminjaman?type=car&carId=${encodeURIComponent(car.id)}&carName=${encodeURIComponent(car.name)}&plate=${encodeURIComponent(car.plateNumber)}`}
                            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-sm shadow-blue-600/20 transition-all active:scale-[0.98]"
                          >
                            <span>Ajukan Peminjaman</span>
                            <ArrowRight size={15} />
                          </Link>
                        ) : borrowedByMe && activeLoan ? (
                          <button
                            type="button"
                            onClick={() => handleFinishCarLoan(activeLoan.id, car.name)}
                            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm shadow-sm transition-all cursor-pointer active:scale-[0.98]"
                          >
                            <CheckCircle2 size={16} />
                            <span>Selesai Peminjaman</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="w-full py-3 px-4 rounded-xl bg-slate-100 text-slate-400 font-bold text-xs sm:text-sm cursor-not-allowed"
                          >
                            {isMaintOrDisabled ? car.status : 'Sedang Digunakan'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= RUANGAN RAPAT TAB ================= */}
        {activeCategory === 'ruangan' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-xs text-slate-500">
                Pilih ruangan rapat dan jadwal yang diinginkan. Sistem otomatis mencegah bentrok jam.
              </p>
              <Link
                href="/jadwal"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-blue-50 text-[#00529c] border border-blue-200 shadow-2xs text-xs font-bold transition-colors shrink-0"
              >
                <CalendarDays size={15} />
                <span>Lihat Jadwal Ruangan</span>
                <ArrowRight size={14} />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {rooms.map((room) => {
                const isDisabled = room.status === 'Perawatan' || room.status === 'Tidak Tersedia';
                const activeBookingsForRoom = roomBookings.filter(
                  (b) =>
                    (b.room_id === room.id || b.room_name?.toLowerCase() === room.name.toLowerCase()) &&
                    (b.status === 'Menunggu' || b.status === 'Disetujui')
                );

                // Check if room is occupied right now
                const now = new Date();
                const ongoingBooking = activeBookingsForRoom.find((b) => {
                  const s = parseDateTime(b.start_date, b.start_time);
                  const e = parseDateTime(b.end_date || b.start_date, b.end_time);
                  return Boolean(s && e && now >= s && now <= e);
                });

                const myActiveBooking = activeBookingsForRoom.find((b) =>
                  isOwnedByMe(b.user_id, b.division, b.borrower_name)
                );

                const todayBookings = activeBookingsForRoom.filter((b) => b.start_date === todayIso);
                const facilityList = room.facilities
                  ? room.facilities
                      .split(',')
                      .map((f) => f.trim())
                      .filter(Boolean)
                  : [];

                return (
                  <article
                    key={room.id}
                    className="bg-white rounded-3xl border border-slate-200/80 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col"
                  >
                    {/* Room Photo Area */}
                    <div className="relative w-full aspect-[16/10] bg-slate-100 overflow-hidden">
                      <Image
                        src={room.image || '/image/ruang-rapat-1.svg'}
                        alt={room.name}
                        fill
                        sizes="(max-width: 768px) 100vw, 50vw"
                        unoptimized={room.image.startsWith('data:') || room.image.endsWith('.svg')}
                        className="object-cover"
                      />

                      <div className="absolute top-3.5 right-3.5 z-10">
                        {isDisabled ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50/95 text-red-600 border border-red-200 text-[11px] font-bold shadow-xs">
                            <span className="w-2 h-2 rounded-full bg-red-500" />
                            {room.status}
                          </span>
                        ) : ongoingBooking ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50/95 text-amber-700 border border-amber-200 text-[11px] font-bold shadow-xs">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                            Sedang Dipakai ({ongoingBooking.end_time})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50/95 text-emerald-700 border border-emerald-200 text-[11px] font-bold shadow-xs">
                            <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            Tersedia
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Room Details */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-3">
                        <div>
                          {room.location && room.location !== '-' && (
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-600 mb-1">
                              <MapPin size={13} />
                              <span>{room.location}</span>
                            </div>
                          )}
                          <h2 className="text-lg font-extrabold text-slate-900 leading-snug">
                            {room.name}
                          </h2>
                        </div>

                        {/* Facilities */}
                        {facilityList.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {facilityList.slice(0, 5).map((fac) => (
                              <span
                                key={fac}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 text-[11px] font-medium border border-slate-200/70"
                              >
                                <Sparkles size={11} className="text-blue-500" />
                                {fac}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Upcoming / Today Schedule Preview */}
                        <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
                            <CalendarDays size={13} className="text-blue-600" />
                            <span>Jadwal Hari Ini</span>
                          </div>
                          {todayBookings.length === 0 ? (
                            <p className="text-[11px] text-emerald-600 font-medium">
                              Belum ada jadwal rapat hari ini — bebas dipilih.
                            </p>
                          ) : (
                            <div className="space-y-1">
                              {todayBookings.slice(0, 3).map((b) => (
                                <div
                                  key={b.id}
                                  className="flex items-center justify-between gap-2 text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-slate-200/70"
                                >
                                  <span className="font-mono font-bold text-blue-700 flex items-center gap-1 shrink-0">
                                    <Clock size={11} />
                                    {b.start_time} - {b.end_time}
                                  </span>
                                  <span className="text-slate-600 truncate">
                                    {b.division || b.borrower_name}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Room Action Buttons */}
                      <div className="space-y-2 pt-1">
                        {isDisabled ? (
                          <button
                            type="button"
                            disabled
                            className="w-full py-3 px-4 rounded-xl bg-slate-100 text-slate-400 font-bold text-xs sm:text-sm cursor-not-allowed"
                          >
                            Ruangan {room.status}
                          </button>
                        ) : (
                          <Link
                            href={`/peminjaman?type=room&roomId=${encodeURIComponent(room.id)}&roomName=${encodeURIComponent(room.name)}`}
                            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-sm shadow-blue-600/20 transition-all active:scale-[0.98]"
                          >
                            <span>Booking Ruang Rapat</span>
                            <ArrowRight size={15} />
                          </Link>
                        )}

                        {myActiveBooking && (
                          <button
                            type="button"
                            onClick={() => handleFinishRoomBooking(myActiveBooking.id, room.name)}
                            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-xs transition-all cursor-pointer"
                          >
                            <CheckCircle2 size={15} />
                            <span>Selesaikan Rapat Anda ({myActiveBooking.start_time}-{myActiveBooking.end_time})</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <BottomNav items={navItems} />
    </div>
  );
}
