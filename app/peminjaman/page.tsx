'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Car,
  DoorOpen,
  User,
  Phone,
  Building2,
  MapPin,
  FileText,
  Calendar,
  Clock,
  Users,
  ShieldCheck,
  Check,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Home,
  History,
  LogOut,
  Loader2,
} from 'lucide-react';
import { INITIAL_CARS, CarData } from '../data/cars';
import { INITIAL_ROOMS, RoomData } from '../data/rooms';
import { clearSession, getSession } from '../lib/auth';
import BottomNav, { BottomNavItem } from '../components/BottomNav';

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
}

interface RoomBookingSlot {
  id: string;
  room_id?: string | null;
  room_name: string;
  start_date: string;
  start_time: string;
  end_time: string;
  borrower_name: string;
  division?: string;
  status: string;
}

function getTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

// Daftar slot jam 24-jam (07:00 s/d 23:00 per 30 menit — tanpa AM/PM)
const TIME_SLOTS: string[] = Array.from({ length: 33 }, (_, i) => {
  const totalMins = 7 * 60 + i * 30;
  const h = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const m = String(totalMins % 60).padStart(2, '0');
  return `${h}:${m}`;
});

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return 0;
  return h * 60 + m;
}

function getDefaultMeetingSchedule(): { date: string; start: string; end: string } {
  const now = new Date();
  const totalMins = now.getHours() * 60 + now.getMinutes();
  const nextSlot = Math.max(7 * 60, Math.ceil((totalMins + 1) / 30) * 30);
  if (nextSlot + 60 > 23 * 60) {
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const date = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    return { date, start: '09:00', end: '11:00' };
  }
  const endMins = Math.min(23 * 60, nextSlot + 120);
  const fmt = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  return {
    date: getTodayIso(),
    start: fmt(nextSlot),
    end: fmt(endMins),
  };
}

function calculateRoomDuration(startDate: string, startTime: string, endTime: string): string {
  if (!startDate || !startTime || !endTime) return '-';
  const start = new Date(`${startDate}T${startTime}:00`);
  const end = new Date(`${startDate}T${endTime}:00`);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return '-';
  const diffMins = Math.floor((end.getTime() - start.getTime()) / (1000 * 60));
  if (diffMins <= 0) return 'Jam selesai harus setelah jam mulai';
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (hours > 0 && mins > 0) return `${hours} Jam ${mins} Menit`;
  if (hours > 0) return `${hours} Jam`;
  return `${mins} Menit`;
}

function PeminjamanContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const typeParam = searchParams.get('type') === 'room' ? 'room' : 'car';
  const carIdParam = searchParams.get('carId') || '';
  const plateParam = searchParams.get('plate') || '';
  const roomIdParam = searchParams.get('roomId') || '';
  const roomNameParam = searchParams.get('roomName') || '';

  const [bookingType, setBookingType] = useState<'car' | 'room'>(typeParam);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [cars, setCars] = useState<CarData[]>(INITIAL_CARS);
  const [rooms, setRooms] = useState<RoomData[]>(INITIAL_ROOMS);
  const [roomSlots, setRoomSlots] = useState<RoomBookingSlot[]>([]);

  const [selectedCar, setSelectedCar] = useState<CarData>(
    INITIAL_CARS.find((c) => c.id === carIdParam || c.plateNumber === plateParam) || INITIAL_CARS[0]
  );
  const [selectedRoom, setSelectedRoom] = useState<RoomData>(
    INITIAL_ROOMS.find((r) => r.id === roomIdParam || r.name === roomNameParam) || INITIAL_ROOMS[0]
  );

  // Shared & specific form fields
  const defaultSchedule = getDefaultMeetingSchedule();
  const [formData, setFormData] = useState({
    namaPeminjam: '',
    nomorTelepon: '',
    divisi: '',
    // Car fields
    tujuan: '',
    keperluan: '',
    pengemudi: 'Saya Sendiri' as 'Saya Sendiri' | 'Driver Perusahaan',
    // Room fields
    tanggalRapat: defaultSchedule.date,
    jamMulai: defaultSchedule.start,
    jamSelesai: defaultSchedule.end,
    jumlahPeserta: '5',
    agendaRapat: '',
    catatanRapat: '',
    persetujuan: false,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [ticketId, setTicketId] = useState('');
  const [submissionTime, setSubmissionTime] = useState('');

  // Load live cars, rooms, bookings, and user session
  useEffect(() => {
    let active = true;

    async function loadInitial() {
      const session = getSession();
      if (session && active) {
        const divDefault =
          session.division && session.division !== '-' ? session.division : session.username || '';
        setFormData((prev) => ({
          ...prev,
          namaPeminjam: prev.namaPeminjam || (session.name && !session.name.startsWith('Staff -') ? session.name : ''),
          nomorTelepon: prev.nomorTelepon || session.phone || '',
          divisi: prev.divisi || divDefault,
        }));
      }

      try {
        const [carsRes, roomsRes, slotsRes] = await Promise.all([
          fetch('/api/cars'),
          fetch('/api/rooms'),
          fetch('/api/room-bookings'),
        ]);
        const [carsJson, roomsJson, slotsJson] = await Promise.all([
          carsRes.json(),
          roomsRes.json(),
          slotsRes.json(),
        ]);

        if (!active) return;

        if (Array.isArray(carsJson.cars) && carsJson.cars.length > 0) {
          const mappedCars: CarData[] = (carsJson.cars as ApiCarRow[]).map((c) => ({
            id: c.id,
            name: c.name,
            plateNumber: c.plate_number,
            image: c.image || '/image/DA 1150 NF.png',
            type: c.type || 'SUV',
            transmission: c.transmission || 'Automatic',
            fuel: c.fuel || 'Bensin',
            status: c.status || 'Tersedia',
          }));
          setCars(mappedCars);
          const matchedCar =
            mappedCars.find((c) => c.id === carIdParam || c.plateNumber === plateParam) || mappedCars[0];
          if (matchedCar) setSelectedCar(matchedCar);
        }

        let resolvedRoom: RoomData | undefined;
        if (Array.isArray(roomsJson.rooms) && roomsJson.rooms.length > 0) {
          const mappedRooms: RoomData[] = (roomsJson.rooms as ApiRoomRow[]).map((r) => ({
            id: r.id,
            name: r.name,
            location: r.location || '',
            capacity: Number(r.capacity) || 10,
            facilities: r.facilities || '-',
            image: r.image || '/image/ruang-rapat-1.svg',
            status: r.status || 'Tersedia',
          }));
          setRooms(mappedRooms);
          resolvedRoom =
            mappedRooms.find((r) => r.id === roomIdParam || r.name === roomNameParam) || mappedRooms[0];
          if (resolvedRoom) setSelectedRoom(resolvedRoom);
        }

        if (Array.isArray(slotsJson.bookings)) {
          const loadedSlots = slotsJson.bookings as RoomBookingSlot[];
          setRoomSlots(loadedSlots);

          // If initial default time conflicts with an existing booking, snap to first free slot
          if (resolvedRoom) {
            const r = resolvedRoom;
            setFormData((prev) => {
              const daySlots = loadedSlots.filter(
                (s) =>
                  (s.room_id === r.id || s.room_name.toLowerCase() === r.name.toLowerCase()) &&
                  s.start_date === prev.tanggalRapat &&
                  (s.status === 'Menunggu' || s.status === 'Disetujui')
              );
              const hasOverlap = (start: string, end: string) => {
                const sMin = timeToMinutes(start);
                const eMin = timeToMinutes(end);
                return daySlots.some(
                  (b) => sMin < timeToMinutes(b.end_time) && eMin > timeToMinutes(b.start_time)
                );
              };
              if (!hasOverlap(prev.jamMulai, prev.jamSelesai)) return prev;

              const freeStart = TIME_SLOTS.slice(0, -1).find((slot) => {
                const t = timeToMinutes(slot);
                return !daySlots.some(
                  (b) => t >= timeToMinutes(b.start_time) && t < timeToMinutes(b.end_time)
                );
              });
              if (!freeStart) return prev;
              const freeStartMin = timeToMinutes(freeStart);
              const freeEnds = TIME_SLOTS.filter(
                (endSlot) => timeToMinutes(endSlot) > freeStartMin && !hasOverlap(freeStart, endSlot)
              );
              const pickedEnd =
                freeEnds.find((e) => timeToMinutes(e) === freeStartMin + 120) ||
                freeEnds.find((e) => timeToMinutes(e) === freeStartMin + 60) ||
                freeEnds[0];
              if (!pickedEnd) return prev;
              return { ...prev, jamMulai: freeStart, jamSelesai: pickedEnd };
            });
          }
        }
      } catch (err) {
        console.error('Failed loading form reference data:', err);
      }
    }

    void loadInitial();
    return () => {
      active = false;
    };
  }, [carIdParam, plateParam, roomIdParam, roomNameParam]);

  const roomDuration = calculateRoomDuration(
    formData.tanggalRapat,
    formData.jamMulai,
    formData.jamSelesai
  );
  const isRoomTimeInvalid =
    bookingType === 'room' && roomDuration.startsWith('Jam selesai');

  const bookedSlotsForSelectedDay = roomSlots.filter(
    (s) =>
      (s.room_id === selectedRoom.id || s.room_name.toLowerCase() === selectedRoom.name.toLowerCase()) &&
      s.start_date === formData.tanggalRapat &&
      (s.status === 'Menunggu' || s.status === 'Disetujui')
  );

  const findStartConflict = (slotTime: string): RoomBookingSlot | undefined => {
    const t = timeToMinutes(slotTime);
    return bookedSlotsForSelectedDay.find((b) => {
      const bStart = timeToMinutes(b.start_time);
      const bEnd = timeToMinutes(b.end_time);
      return t >= bStart && t < bEnd;
    });
  };

  const findRangeConflict = (startTime: string, endTime: string): RoomBookingSlot | undefined => {
    const sMin = timeToMinutes(startTime);
    const eMin = timeToMinutes(endTime);
    if (eMin <= sMin) return undefined;
    return bookedSlotsForSelectedDay.find((b) => {
      const bStart = timeToMinutes(b.start_time);
      const bEnd = timeToMinutes(b.end_time);
      return sMin < bEnd && eMin > bStart;
    });
  };

  const activeRangeConflict =
    bookingType === 'room'
      ? findRangeConflict(formData.jamMulai, formData.jamSelesai)
      : undefined;

  const availableStartSlots = TIME_SLOTS.slice(0, -1).filter((t) => !findStartConflict(t));
  const isSelectedDayFull = bookingType === 'room' && availableStartSlots.length === 0;

  const handleStartTimeChange = (newStart: string) => {
    const startMin = timeToMinutes(newStart);
    const currentEndMin = timeToMinutes(formData.jamSelesai);
    const currentValid =
      currentEndMin > startMin && !findRangeConflict(newStart, formData.jamSelesai);

    let nextEnd = formData.jamSelesai;
    if (!currentValid) {
      // Pick preferred +2h, else +1h, else first valid 30m end slot
      const validEnds = TIME_SLOTS.filter(
        (t) => timeToMinutes(t) > startMin && !findRangeConflict(newStart, t)
      );
      const preferred =
        validEnds.find((t) => timeToMinutes(t) === startMin + 120) ||
        validEnds.find((t) => timeToMinutes(t) === startMin + 60) ||
        validEnds[0];
      if (preferred) nextEnd = preferred;
    }

    setFormData((prev) => ({
      ...prev,
      jamMulai: newStart,
      jamSelesai: nextEnd,
    }));
    setErrorMsg('');
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (bookingType === 'room') {
      if (isSelectedDayFull) {
        setErrorMsg('Semua jam pada tanggal ini sudah terisi. Silakan pilih tanggal lain.');
        return;
      }
      if (isRoomTimeInvalid) {
        setErrorMsg('Jam selesai rapat harus lebih besar dari jam mulai.');
        return;
      }
      if (activeRangeConflict) {
        setErrorMsg(
          `Jam ${formData.jamMulai} – ${formData.jamSelesai} bentrok dengan jadwal ${activeRangeConflict.start_time} – ${activeRangeConflict.end_time} (${activeRangeConflict.division || activeRangeConflict.borrower_name}). Silakan pilih jam lain.`
        );
        return;
      }
    }

    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinalSubmit = async () => {
    if (!formData.persetujuan || isSubmitting) return;
    setErrorMsg('');
    setIsSubmitting(true);

    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const nowStr = `${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} WITA`;

    try {
      const session = getSession();

      if (bookingType === 'car') {
        const startDate = getTodayIso();
        const startTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        const res = await fetch('/api/peminjaman', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: session?.id || null,
            borrower_name: formData.namaPeminjam || session?.name || 'Staff Pelindo',
            nip: session?.nip || '',
            phone: formData.nomorTelepon,
            division: formData.divisi,
            car_id: selectedCar.id || null,
            car_name: selectedCar.name,
            plate_number: selectedCar.plateNumber,
            start_date: startDate,
            start_time: startTime,
            end_date: '-',
            end_time: '-',
            duration: 'Berjalan',
            destination: formData.tujuan,
            purpose: formData.keperluan,
            driver_option: formData.pengemudi,
          }),
        });

        const json = await res.json();
        if (!res.ok || json.error) {
          setErrorMsg(json.error || 'Gagal menyimpan pengajuan mobil.');
          setIsSubmitting(false);
          return;
        }
        setTicketId(json.peminjaman?.id || '-');
      } else {
        const res = await fetch('/api/room-bookings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: session?.id || null,
            borrower_name: formData.namaPeminjam || session?.name || 'Staff Pelindo',
            nip: session?.nip || '',
            phone: formData.nomorTelepon,
            division: formData.divisi,
            room_id: selectedRoom.id || null,
            room_name: selectedRoom.name,
            location: selectedRoom.location,
            start_date: formData.tanggalRapat,
            start_time: formData.jamMulai,
            end_date: formData.tanggalRapat,
            end_time: formData.jamSelesai,
            duration: roomDuration,
            participants: Number(formData.jumlahPeserta) || 1,
            agenda: formData.agendaRapat,
            notes: formData.catatanRapat,
          }),
        });

        const json = await res.json();
        if (!res.ok || json.error) {
          setErrorMsg(json.error || 'Gagal menyimpan booking ruangan rapat.');
          setIsSubmitting(false);
          return;
        }
        setTicketId(json.booking?.id || '-');
      }

      setSubmissionTime(nowStr);
      setStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setErrorMsg('Tidak dapat terhubung ke server. Periksa koneksi lalu coba lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const navItems: BottomNavItem[] = [
    {
      id: 'home',
      label: 'Beranda',
      icon: <Home size={19} />,
      onClick: () => router.push('/dashboard'),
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
      <div className="max-w-4xl mx-auto space-y-5">
        {/* Top Navigation & Title */}
        {step < 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => (step === 2 ? setStep(1) : router.push('/dashboard'))}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-2xs cursor-pointer"
              >
                <ArrowLeft size={15} />
                <span>Kembali</span>
              </button>

              {/* Category Switcher in Step 1 */}
              {step === 1 && (
                <div className="bg-white p-1 rounded-xl border border-slate-200/80 inline-flex gap-1 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingType('car');
                      setErrorMsg('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      bookingType === 'car'
                        ? 'bg-[#00529c] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Car size={14} />
                    <span>Mobil</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBookingType('room');
                      setErrorMsg('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      bookingType === 'room'
                        ? 'bg-[#00529c] text-white'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <DoorOpen size={14} />
                    <span>Ruang Rapat</span>
                  </button>
                </div>
              )}
            </div>

            <div className="text-center space-y-3">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                {step === 1
                  ? bookingType === 'car'
                    ? 'Form Peminjaman Mobil'
                    : 'Form Booking Ruang Rapat'
                  : 'Konfirmasi Pengajuan'}
              </h1>

              {/* Compact Stepper */}
              <div className="flex items-center justify-center gap-2 sm:gap-3 text-[11px] font-bold">
                <div className="flex items-center gap-1.5 text-blue-600">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center">
                    {step > 1 ? <Check size={13} strokeWidth={3} /> : '1'}
                  </span>
                  <span>Detail</span>
                </div>
                <div className={`w-10 sm:w-16 h-0.5 ${step >= 2 ? 'bg-blue-600' : 'bg-slate-300'}`} />
                <div className={`flex items-center gap-1.5 ${step >= 2 ? 'text-blue-600' : 'text-slate-400'}`}>
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      step >= 2 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    2
                  </span>
                  <span>Konfirmasi</span>
                </div>
                <div className="w-10 sm:w-16 h-0.5 bg-slate-300" />
                <div className="flex items-center gap-1.5 text-slate-400">
                  <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-500 flex items-center justify-center">
                    3
                  </span>
                  <span>Selesai</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && step < 3 && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-xs font-semibold flex items-start gap-2.5 shadow-2xs">
            <AlertCircle size={17} className="shrink-0 mt-0.5 text-red-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ================= STEP 1: FORM ================= */}
        {step === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Selected Facility Card */}
            <div className="lg:col-span-4 bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-3">
              <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
                {bookingType === 'car' ? 'Mobil Dipilih' : 'Ruangan Dipilih'}
              </p>

              {bookingType === 'car' ? (
                <>
                  <div className="relative w-full aspect-[16/10] bg-slate-50 rounded-2xl overflow-hidden">
                    <Image
                      src={selectedCar.image}
                      alt={selectedCar.name}
                      fill
                      sizes="(max-width: 1024px) 100vw, 33vw"
                      loading="eager"
                      unoptimized={selectedCar.image.startsWith('data:') || selectedCar.image.endsWith('.svg')}
                      className="object-contain p-2"
                    />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">{selectedCar.name}</h2>
                    <p className="text-xs font-mono font-bold text-blue-600">{selectedCar.plateNumber}</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {selectedCar.type} • {selectedCar.transmission} • {selectedCar.fuel}
                    </p>
                  </div>

                  {/* Live Car Selector */}
                  {cars.length > 1 && (
                    <div className="pt-2 border-t border-slate-100">
                      <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                        Ganti Mobil
                      </label>
                      <select
                        value={selectedCar.id}
                        onChange={(e) => {
                          const found = cars.find((c) => c.id === e.target.value);
                          if (found) setSelectedCar(found);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                      >
                        {cars.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.plateNumber})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="relative w-full aspect-[16/10] bg-slate-100 rounded-2xl overflow-hidden">
                    <Image
                      src={selectedRoom.image || '/image/ruang-rapat-1.svg'}
                      alt={selectedRoom.name}
                      fill
                      sizes="(max-width: 1024px) 100vw, 33vw"
                      loading="eager"
                      unoptimized={selectedRoom.image.startsWith('data:') || selectedRoom.image.endsWith('.svg')}
                      className="object-cover"
                    />
                  </div>
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">{selectedRoom.name}</h2>
                    {selectedRoom.location && selectedRoom.location !== '-' && (
                      <p className="text-xs font-semibold text-blue-600">{selectedRoom.location}</p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1">
                      {selectedRoom.facilities}
                    </p>
                  </div>

                  {/* Live Room Selector */}
                  {rooms.length > 1 && (
                    <div className="pt-2 border-t border-slate-100">
                      <label className="text-[11px] font-semibold text-slate-500 block mb-1">
                        Pilih Ruangan Rapat
                      </label>
                      <select
                        value={selectedRoom.id}
                        onChange={(e) => {
                          const found = rooms.find((r) => r.id === e.target.value);
                          if (found) setSelectedRoom(found);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-500"
                      >
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Existing Booked Slots on Chosen Date */}
                  <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-100 space-y-1.5">
                    <p className="text-[11px] font-bold text-blue-800">
                      Jadwal Terisi ({formData.tanggalRapat})
                    </p>
                    {bookedSlotsForSelectedDay.length === 0 ? (
                      <p className="text-[11px] text-emerald-700 font-medium">
                        Kosong seharian — semua jam tersedia.
                      </p>
                    ) : (
                      <ul className="space-y-1 text-[11px]">
                        {bookedSlotsForSelectedDay.map((s) => (
                          <li key={s.id} className="flex justify-between text-slate-700 bg-white px-2 py-1 rounded-lg">
                            <span className="font-mono font-bold text-red-600">
                              {s.start_time} - {s.end_time}
                            </span>
                            <span className="truncate ml-2">{s.division || s.borrower_name}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Form Card */}
            <form
              onSubmit={handleStep1Submit}
              className="lg:col-span-8 bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/80 shadow-xs space-y-4"
            >
              <h2 className="text-sm font-extrabold text-slate-900 pb-3 border-b border-slate-100">
                Data Peminjam & Detail {bookingType === 'car' ? 'Perjalanan' : 'Rapat'}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Nama Peminjam</label>
                  <input
                    type="text"
                    required
                    placeholder="Nama lengkap"
                    value={formData.namaPeminjam}
                    onChange={(e) => setFormData({ ...formData, namaPeminjam: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">Nomor Telepon / WA</label>
                  <input
                    type="tel"
                    required
                    placeholder="0812 3456 7890"
                    value={formData.nomorTelepon}
                    onChange={(e) => setFormData({ ...formData, nomorTelepon: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Divisi / Unit</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Operasi Pelabuhan"
                  value={formData.divisi}
                  onChange={(e) => setFormData({ ...formData, divisi: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white"
                />
              </div>

              {bookingType === 'car' ? (
                <>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Tujuan / Lokasi Perjalanan</label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Kantor Pelindo Regional 3, Banjarmasin"
                      value={formData.tujuan}
                      onChange={(e) => setFormData({ ...formData, tujuan: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Keperluan Dinas</label>
                    <textarea
                      rows={3}
                      required
                      placeholder="Kunjungan kerja dan koordinasi operasional pelabuhan."
                      value={formData.keperluan}
                      onChange={(e) => setFormData({ ...formData, keperluan: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white resize-none"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-slate-700 block">Layanan Pengemudi</label>
                    <div className="grid grid-cols-2 gap-3">
                      {(['Saya Sendiri', 'Driver Perusahaan'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setFormData({ ...formData, pengemudi: opt })}
                          className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            formData.pengemudi === opt
                              ? 'bg-blue-50 border-blue-500 text-blue-700'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">Tanggal Rapat</label>
                      <input
                        type="date"
                        required
                        value={formData.tanggalRapat}
                        onChange={(e) => {
                          setFormData({ ...formData, tanggalRapat: e.target.value });
                          setErrorMsg('');
                        }}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">Jam Mulai (24 Jam)</label>
                      <select
                        required
                        value={formData.jamMulai}
                        onChange={(e) => handleStartTimeChange(e.target.value)}
                        className={`w-full px-3 py-2.5 rounded-xl border text-xs font-semibold focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white ${
                          activeRangeConflict
                            ? 'border-red-400 text-red-700 bg-red-50/40'
                            : 'border-slate-200 text-slate-900'
                        }`}
                      >
                        {TIME_SLOTS.slice(0, -1).map((slot) => {
                          const conflict = findStartConflict(slot);
                          return (
                            <option key={slot} value={slot} disabled={Boolean(conflict)}>
                              {conflict
                                ? `${slot} — Terpakai (${conflict.division || conflict.borrower_name})`
                                : `${slot} WITA`}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">Jam Selesai (24 Jam)</label>
                      <select
                        required
                        value={formData.jamSelesai}
                        onChange={(e) => {
                          setFormData({ ...formData, jamSelesai: e.target.value });
                          setErrorMsg('');
                        }}
                        className={`w-full px-3 py-2.5 rounded-xl border text-xs font-semibold focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white ${
                          isRoomTimeInvalid || activeRangeConflict
                            ? 'border-red-400 text-red-700 bg-red-50/40'
                            : 'border-slate-200 text-slate-900'
                        }`}
                      >
                        {TIME_SLOTS.slice(1).map((slot) => {
                          const tooEarly = timeToMinutes(slot) <= timeToMinutes(formData.jamMulai);
                          const conflict = !tooEarly
                            ? findRangeConflict(formData.jamMulai, slot)
                            : undefined;
                          const isDisabled = tooEarly || Boolean(conflict);
                          return (
                            <option key={slot} value={slot} disabled={isDisabled}>
                              {conflict
                                ? `${slot} — Bentrok (${conflict.division || conflict.borrower_name})`
                                : `${slot} WITA`}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {/* Real-time Conflict Warning Banner */}
                  {(activeRangeConflict || isSelectedDayFull) && (
                    <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-start gap-2">
                      <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-500" />
                      <span>
                        {isSelectedDayFull
                          ? 'Semua jam pada tanggal ini sudah terisi. Silakan pilih tanggal lain.'
                          : `Jam ${formData.jamMulai} – ${formData.jamSelesai} sudah digunakan oleh ${activeRangeConflict?.division || activeRangeConflict?.borrower_name} (${activeRangeConflict?.start_time} – ${activeRangeConflict?.end_time}). Silakan pilih jam lain yang tersedia.`}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">
                        Estimasi Jumlah Peserta
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={formData.jumlahPeserta}
                        onChange={(e) => setFormData({ ...formData, jumlahPeserta: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">Durasi Rapat</label>
                      <div
                        className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold ${
                          isRoomTimeInvalid
                            ? 'bg-red-50 border-red-200 text-red-600'
                            : 'bg-blue-50 border-blue-100 text-blue-700'
                        }`}
                      >
                        {roomDuration}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Agenda / Judul Rapat</label>
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Rapat Evaluasi Operasional Mingguan"
                      value={formData.agendaRapat}
                      onChange={(e) => setFormData({ ...formData, agendaRapat: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Catatan / Kebutuhan Tambahan <span className="text-slate-400 font-normal">(Opsional)</span>
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Contoh: Butuh kabel HDMI, proyektor, atau konsumsi rapat."
                      value={formData.catatanRapat}
                      onChange={(e) => setFormData({ ...formData, catatanRapat: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-blue-500 bg-slate-50/50 focus:bg-white resize-none"
                    />
                  </div>
                </>
              )}

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={bookingType === 'room' && (isRoomTimeInvalid || Boolean(activeRangeConflict) || isSelectedDayFull)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm shadow-sm transition-all cursor-pointer"
                >
                  <span>Lanjut ke Konfirmasi</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ================= STEP 2: KONFIRMASI ================= */}
        {step === 2 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/80 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-sm font-extrabold text-slate-900">Ringkasan Pengajuan</h2>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  Ubah Detail
                </button>
              </div>

              <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-4 flex items-center gap-4">
                <div className="relative w-24 h-16 rounded-xl bg-white border border-slate-200/70 shrink-0 overflow-hidden">
                  <Image
                    src={bookingType === 'car' ? selectedCar.image : selectedRoom.image}
                    alt={bookingType === 'car' ? selectedCar.name : selectedRoom.name}
                    fill
                    sizes="96px"
                    unoptimized
                    className={bookingType === 'car' ? 'object-contain p-1' : 'object-cover'}
                  />
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-blue-600">
                    {bookingType === 'car' ? 'Mobil Dinas' : 'Ruangan Rapat'}
                  </span>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    {bookingType === 'car' ? selectedCar.name : selectedRoom.name}
                  </h3>
                  <p className="text-xs text-slate-600 font-medium">
                    {bookingType === 'car' ? selectedCar.plateNumber : selectedRoom.location}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="flex items-start gap-2.5">
                  <User size={15} className="text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-400">Peminjam</p>
                    <p className="font-bold text-slate-800">{formData.namaPeminjam}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Phone size={15} className="text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-400">Nomor Telepon</p>
                    <p className="font-bold text-slate-800">{formData.nomorTelepon}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Building2 size={15} className="text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[11px] text-slate-400">Divisi</p>
                    <p className="font-bold text-slate-800">{formData.divisi}</p>
                  </div>
                </div>

                {bookingType === 'car' ? (
                  <>
                    <div className="flex items-start gap-2.5">
                      <MapPin size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px] text-slate-400">Tujuan</p>
                        <p className="font-bold text-slate-800">{formData.tujuan}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 sm:col-span-2">
                      <FileText size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px] text-slate-400">Keperluan & Pengemudi</p>
                        <p className="font-semibold text-slate-800">{formData.keperluan}</p>
                        <p className="text-[11px] text-blue-600 font-bold mt-0.5">
                          Pengemudi: {formData.pengemudi}
                        </p>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-2.5">
                      <Users size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px] text-slate-400">Peserta</p>
                        <p className="font-bold text-slate-800">{formData.jumlahPeserta} Orang</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Calendar size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px] text-slate-400">Tanggal Rapat</p>
                        <p className="font-bold text-slate-800">{formData.tanggalRapat}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Clock size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px] text-slate-400">Waktu & Durasi</p>
                        <p className="font-bold text-slate-800">
                          {formData.jamMulai} - {formData.jamSelesai} ({roomDuration})
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5 sm:col-span-2">
                      <FileText size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[11px] text-slate-400">Agenda Rapat</p>
                        <p className="font-bold text-slate-800">{formData.agendaRapat}</p>
                        {formData.catatanRapat && (
                          <p className="text-[11px] text-slate-500 mt-0.5">Catatan: {formData.catatanRapat}</p>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <label className="flex items-start gap-2.5 pt-4 border-t border-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.persetujuan}
                  onChange={(e) => setFormData({ ...formData, persetujuan: e.target.checked })}
                  className="w-4 h-4 mt-0.5 rounded text-blue-600 cursor-pointer"
                />
                <span className="text-xs text-slate-600 leading-relaxed">
                  Saya menyatakan data di atas benar dan bersedia menjaga kebersihan serta mematuhi tata tertib fasilitas perusahaan.
                </span>
              </label>

              <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  disabled={!formData.persetujuan || isSubmitting}
                  onClick={handleFinalSubmit}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs sm:text-sm shadow-sm transition-all cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Mengirim...</span>
                    </>
                  ) : (
                    <>
                      <span>Kirim Pengajuan</span>
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white rounded-3xl p-5 border border-blue-100 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                <ShieldCheck size={17} className="text-blue-600" />
                <span>Tata Tertib Peminjaman</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
                <li>Gunakan fasilitas sesuai keperluan kedinasan yang diajukan.</li>
                <li>Jaga kebersihan, kerapian, dan kondisi peralatan/kendaraan.</li>
                <li>Selesaikan peminjaman tepat waktu agar divisi lain dapat menggunakannya.</li>
              </ul>
            </div>
          </div>
        )}

        {/* ================= STEP 3: SELESAI ================= */}
        {step === 3 && (
          <div className="max-w-lg mx-auto bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm text-center space-y-5 mt-4">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                <Check size={24} strokeWidth={3} />
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold text-slate-900">
                Pengajuan Berhasil Dikirim!
              </h2>
              <p className="text-xs text-slate-500">
                Permintaan {bookingType === 'car' ? 'mobil dinas' : 'ruangan rapat'} Anda sedang menunggu persetujuan Admin.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/70 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">No. Reservasi</span>
                <span className="font-mono font-extrabold text-blue-700">{ticketId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fasilitas</span>
                <span className="font-bold text-slate-800">
                  {bookingType === 'car' ? `${selectedCar.name} (${selectedCar.plateNumber})` : selectedRoom.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Waktu Pengajuan</span>
                <span className="font-semibold text-slate-700">{submissionTime}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Status</span>
                <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                  Menunggu Persetujuan
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Link
                href="/dashboard"
                className="py-3 px-4 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 text-center"
              >
                Kembali ke Beranda
              </Link>
              <Link
                href="/riwayat"
                className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold text-center shadow-sm"
              >
                Lihat Riwayat
              </Link>
            </div>
          </div>
        )}
      </div>

      {step === 3 && <BottomNav items={navItems} />}
    </div>
  );
}

export default function PeminjamanPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#eaf4fd] flex items-center justify-center text-xs font-semibold text-slate-600">
          Memuat halaman peminjaman...
        </div>
      }
    >
      <PeminjamanContent />
    </Suspense>
  );
}
