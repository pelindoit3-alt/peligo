'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Car,
  DoorOpen,
  Calendar,
  MapPin,
  FileText,
  FileSpreadsheet,
  LogOut,
  User,
  Home,
  History,
  Users,
  SlidersHorizontal,
  ChevronDown,
  XCircle,
  CheckCircle2,
} from 'lucide-react';
import { getSession, clearSession, SessionUser } from '../lib/auth';
import {
  exportToExcel,
  exportToPDF,
  ExportItem,
  PeriodFilterMode,
  getCurrentMonthValue,
  matchesPeriodFilter,
  formatPeriodInfo,
} from '../lib/exportUtils';
import BottomNav, { BottomNavItem } from '../components/BottomNav';
import PeriodFilterBar from '../components/PeriodFilterBar';

type BookingStatus = 'Menunggu' | 'Disetujui' | 'Selesai' | 'Ditolak' | 'Dibatalkan';

interface ApiCarBooking {
  id: string;
  user_id?: string | null;
  borrower_name?: string;
  division?: string;
  car_name: string;
  plate_number: string;
  start_date: string;
  start_time?: string;
  end_date?: string;
  end_time?: string;
  duration?: string;
  destination: string;
  purpose?: string;
  driver_option?: string;
  status: BookingStatus;
  request_date?: string;
}

interface ApiRoomBooking {
  id: string;
  user_id?: string | null;
  borrower_name?: string;
  division?: string;
  room_name: string;
  location?: string;
  start_date: string;
  start_time: string;
  end_date?: string;
  end_time: string;
  duration?: string;
  participants?: number;
  agenda: string;
  notes?: string;
  status: BookingStatus;
  request_date?: string;
}

export interface RiwayatItem {
  id: string;
  userId?: string | null;
  category: 'Mobil Dinas' | 'Ruangan Rapat';
  borrowerName: string;
  division: string;
  facilityName: string;
  facilityMeta: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  duration: string;
  destinationOrAgenda: string;
  detailInfo: string;
  participantsOrDriver: string;
  status: BookingStatus;
  requestTimestamp: number;
  requestDateLabel: string;
}

function parseStartDateTimeWita(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || dateStr === '-') return null;
  let formatted = dateStr.trim();
  if (formatted.includes('/')) {
    const parts = formatted.split('/');
    if (parts.length === 3) {
      formatted =
        parts[0].length === 4
          ? `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`
          : `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  const time = timeStr && timeStr !== '-' ? timeStr.trim() : '00:00';
  const dt = new Date(`${formatted}T${time}:00+08:00`);
  return isNaN(dt.getTime()) ? null : dt.getTime();
}

export default function RiwayatPage() {
  const router = useRouter();
  const [categoryTab, setCategoryTab] = useState<'Semua' | 'Mobil Dinas' | 'Ruangan Rapat'>('Semua');
  const [statusTab, setStatusTab] = useState<'Semua' | BookingStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [periodMode, setPeriodMode] = useState<PeriodFilterMode>('all');
  const [periodMonth, setPeriodMonth] = useState<string>(() => getCurrentMonthValue());
  const [periodStart, setPeriodStart] = useState<string>('');
  const [periodEnd, setPeriodEnd] = useState<string>('');
  const [items, setItems] = useState<RiwayatItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [session, setSession] = useState<SessionUser | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const userRole = session?.role ?? null;

  useEffect(() => {
    let active = true;

    async function fetchAllHistory() {
      const currentSession = getSession();
      if (active) {
        setSession(currentSession);
        setNowMs(Date.now());
      }

      try {
        const [carRes, roomRes] = await Promise.all([
          fetch('/api/peminjaman'),
          fetch('/api/room-bookings'),
        ]);
        const [carJson, roomJson] = await Promise.all([carRes.json(), roomRes.json()]);
        if (!active) return;

        const merged: RiwayatItem[] = [];

        if (Array.isArray(carJson.peminjaman)) {
          for (const p of carJson.peminjaman as ApiCarBooking[]) {
            merged.push({
              id: p.id,
              userId: p.user_id,
              category: 'Mobil Dinas',
              borrowerName: p.borrower_name || 'Staff',
              division: p.division || '-',
              facilityName: p.car_name,
              facilityMeta: p.plate_number,
              startDate: p.start_date,
              startTime: p.start_time || '-',
              endDate: p.end_date || '-',
              endTime: p.end_time || '-',
              duration: p.duration || '-',
              destinationOrAgenda: p.destination,
              detailInfo: p.purpose || '-',
              participantsOrDriver: p.driver_option || 'Saya Sendiri',
              status: p.status,
              requestTimestamp: p.request_date ? new Date(p.request_date).getTime() : 0,
              requestDateLabel: p.request_date ? new Date(p.request_date).toLocaleString('id-ID') : '-',
            });
          }
        }

        if (Array.isArray(roomJson.bookings)) {
          for (const b of roomJson.bookings as ApiRoomBooking[]) {
            merged.push({
              id: b.id,
              userId: b.user_id,
              category: 'Ruangan Rapat',
              borrowerName: b.borrower_name || 'Staff',
              division: b.division || '-',
              facilityName: b.room_name,
              facilityMeta: b.location || 'Ruang Rapat',
              startDate: b.start_date,
              startTime: b.start_time,
              endDate: b.end_date || b.start_date,
              endTime: b.end_time,
              duration: b.duration || '-',
              destinationOrAgenda: b.agenda,
              detailInfo: b.notes || '-',
              participantsOrDriver: `${b.participants || 1} Peserta`,
              status: b.status,
              requestTimestamp: b.request_date ? new Date(b.request_date).getTime() : 0,
              requestDateLabel: b.request_date ? new Date(b.request_date).toLocaleString('id-ID') : '-',
            });
          }
        }

        merged.sort((a, b) => b.requestTimestamp - a.requestTimestamp);
        setItems(merged);
      } catch (e) {
        console.error('Failed to load riwayat:', e);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void fetchAllHistory();
    return () => {
      active = false;
    };
  }, []);

  const canCancelItem = (item: RiwayatItem): boolean => {
    if (!session) return false;
    const isAdmin = session.role === 'Admin' || session.role === 'Superadmin';
    const isOwner = Boolean(
      (item.userId && session.id && item.userId === session.id) ||
        (session.division &&
          item.division &&
          session.division.toLowerCase() === item.division.toLowerCase()) ||
        (session.username &&
          item.division &&
          session.username.toLowerCase() === item.division.toLowerCase()) ||
        (session.name &&
          item.borrowerName &&
          session.name.toLowerCase() === item.borrowerName.toLowerCase())
    );
    if (!isOwner && !isAdmin) return false;

    if (item.status === 'Menunggu') return true;
    if (item.status === 'Disetujui') {
      const startMs = parseStartDateTimeWita(item.startDate, item.startTime);
      if (startMs && nowMs > 0) {
        return startMs > nowMs;
      }
    }
    return false;
  };

  const handleCancelBooking = async (item: RiwayatItem) => {
    if (
      !confirm(
        `Batalkan pengajuan ${item.facilityName} (${item.startDate} ${item.startTime})? Slot jadwal akan langsung terbuka kembali.`
      )
    ) {
      return;
    }

    setCancellingId(`${item.category}-${item.id}`);
    const endpoint =
      item.category === 'Mobil Dinas'
        ? `/api/peminjaman/${encodeURIComponent(item.id)}`
        : `/api/room-bookings/${encodeURIComponent(item.id)}`;

    try {
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'Dibatalkan' }),
      });

      if (!res.ok) {
        alert('Gagal membatalkan pengajuan. Silakan coba lagi.');
        return;
      }

      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id && i.category === item.category ? { ...i, status: 'Dibatalkan' } : i
        )
      );
      setToast(`Pengajuan ${item.id} (${item.facilityName}) berhasil dibatalkan.`);
      setTimeout(() => setToast(null), 4000);
    } catch {
      alert('Terjadi kesalahan jaringan saat membatalkan pengajuan.');
    } finally {
      setCancellingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return items.filter((item) => {
      const matchCat = categoryTab === 'Semua' || item.category === categoryTab;
      const matchStatus = statusTab === 'Semua' || item.status === statusTab;
      const matchPeriod = matchesPeriodFilter(
        item.startDate,
        periodMode,
        periodMonth,
        periodStart,
        periodEnd
      );
      const matchSearch =
        !q ||
        item.id.toLowerCase().includes(q) ||
        item.borrowerName.toLowerCase().includes(q) ||
        item.division.toLowerCase().includes(q) ||
        item.facilityName.toLowerCase().includes(q) ||
        item.facilityMeta.toLowerCase().includes(q) ||
        item.destinationOrAgenda.toLowerCase().includes(q);
      return matchCat && matchStatus && matchPeriod && matchSearch;
    });
  }, [items, categoryTab, statusTab, searchQuery, periodMode, periodMonth, periodStart, periodEnd]);

  const periodInfo = useMemo(
    () => formatPeriodInfo(periodMode, periodMonth, periodStart, periodEnd),
    [periodMode, periodMonth, periodStart, periodEnd]
  );

  const toExportItems = (): ExportItem[] =>
    filteredItems.map((i) => ({
      id: i.id,
      category: i.category,
      borrowerName: i.borrowerName,
      division: i.division,
      carName: i.facilityName,
      plateNumber: i.facilityMeta,
      startDate: i.startDate,
      startTime: i.startTime,
      endDate: i.endDate,
      endTime: i.endTime,
      duration: i.duration,
      destination: i.destinationOrAgenda,
      purpose: i.detailInfo,
      driverOption: i.participantsOrDriver,
      status: i.status,
      requestDate: i.requestDateLabel,
    }));

  const getStatusBadge = (status: RiwayatItem['status']) => {
    switch (status) {
      case 'Menunggu':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'Disetujui':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Selesai':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Ditolak':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'Dibatalkan':
        return 'bg-slate-100 text-slate-600 border-slate-200';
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
      id: 'jadwal',
      label: 'Jadwal',
      icon: <Calendar size={19} />,
      onClick: () => router.push('/jadwal'),
    },
    {
      id: 'riwayat',
      label: 'Riwayat',
      icon: <History size={19} />,
      active: true,
      onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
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
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Header */}
        <div className="space-y-1">
          <p className="text-[11px] font-bold tracking-wider text-blue-600 uppercase">Arsip Aktivitas</p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Riwayat Peminjaman
          </h1>
          <p className="text-xs text-slate-500">
            Pantau status peminjaman mobil dinas maupun booking ruangan rapat.
          </p>
        </div>

        {/* Category Pill Switcher */}
        <div className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-3 gap-1">
          {(
            [
              { value: 'Semua', shortLabel: 'Semua', fullLabel: 'Semua' },
              { value: 'Mobil Dinas', shortLabel: 'Mobil', fullLabel: 'Mobil Dinas' },
              { value: 'Ruangan Rapat', shortLabel: 'Ruangan', fullLabel: 'Ruangan Rapat' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => setCategoryTab(cat.value)}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                categoryTab === cat.value
                  ? 'bg-[#00529c] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat.value === 'Mobil Dinas' && <Car size={14} className="shrink-0" />}
              {cat.value === 'Ruangan Rapat' && <DoorOpen size={14} className="shrink-0" />}
              <span className="sm:hidden">{cat.shortLabel}</span>
              <span className="hidden sm:inline">{cat.fullLabel}</span>
            </button>
          ))}
        </div>

        {/* Search, Status Filter Dropdown & Admin Export */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-1">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari ID, fasilitas, atau agenda..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 shadow-2xs"
              />
            </div>

            {/* Clean Mobile-Friendly Status Filter Dropdown */}
            <div className="relative shrink-0">
              <SlidersHorizontal
                size={14}
                className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                  statusTab === 'Semua' ? 'text-slate-500' : 'text-blue-600'
                }`}
              />
              <select
                aria-label="Filter status peminjaman"
                value={statusTab}
                onChange={(e) => setStatusTab(e.target.value as 'Semua' | BookingStatus)}
                className={`appearance-none pl-8 pr-8 py-2.5 rounded-xl text-xs font-bold border shadow-2xs cursor-pointer focus:outline-none focus:border-blue-500 transition-colors ${
                  statusTab === 'Semua'
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-blue-50 border-blue-300 text-blue-700'
                }`}
              >
                <option value="Semua">Semua Status</option>
                <option value="Menunggu">Menunggu</option>
                <option value="Disetujui">Disetujui</option>
                <option value="Selesai">Selesai</option>
                <option value="Ditolak">Ditolak</option>
                <option value="Dibatalkan">Dibatalkan</option>
              </select>
              <ChevronDown
                size={14}
                className={`absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                  statusTab === 'Semua' ? 'text-slate-400' : 'text-blue-600'
                }`}
              />
            </div>
          </div>

          {(userRole === 'Admin' || userRole === 'Superadmin') && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  exportToExcel(toExportItems(), 'Riwayat_Peminjaman', periodInfo.fileSuffix)
                }
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet size={15} />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportToPDF(
                    toExportItems(),
                    'Riwayat_Peminjaman',
                    'Laporan Riwayat Peminjaman Mobil Dinas & Ruangan Rapat',
                    periodInfo.label,
                    periodInfo.fileSuffix
                  )
                }
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-bold cursor-pointer"
              >
                <FileText size={15} />
                <span>PDF</span>
              </button>
            </div>
          )}
        </div>

        {/* Filter Periode (Bulan / Rentang Tanggal) */}
        <PeriodFilterBar
          mode={periodMode}
          monthValue={periodMonth}
          rangeStart={periodStart}
          rangeEnd={periodEnd}
          totalCount={filteredItems.length}
          onModeChange={setPeriodMode}
          onMonthChange={setPeriodMonth}
          onRangeStartChange={setPeriodStart}
          onRangeEndChange={setPeriodEnd}
          onReset={() => {
            setPeriodMode('all');
            setPeriodStart('');
            setPeriodEnd('');
          }}
        />

        {/* Content List */}
        {isLoading ? (
          <div className="py-16 text-center text-slate-500 text-xs font-medium bg-white rounded-3xl border border-slate-200/80">
            <div className="animate-spin w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full mx-auto mb-2" />
            Memuat riwayat peminjaman...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200/80 p-10 text-center space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <FileText size={22} />
            </div>
            <h3 className="text-sm font-bold text-slate-800">Belum Ada Riwayat</h3>
            <p className="text-xs text-slate-500 max-w-xs mx-auto">
              Tidak ditemukan data peminjaman pada filter yang dipilih.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredItems.map((item) => {
              const isRoom = item.category === 'Ruangan Rapat';
              return (
                <article
                  key={`${item.category}-${item.id}`}
                  className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs hover:shadow-sm transition-all space-y-3.5"
                >
                  {/* Top Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                          isRoom
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-sky-50 text-sky-700 border-sky-200'
                        }`}
                      >
                        {isRoom ? <DoorOpen size={12} /> : <Car size={12} />}
                        {item.category}
                      </span>
                      <span className="text-xs font-mono font-bold text-slate-700">{item.id}</span>
                    </div>

                    <span
                      className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold border ${getStatusBadge(item.status)}`}
                    >
                      {item.status}
                    </span>
                  </div>

                  {/* Info Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="space-y-0.5">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <User size={12} /> Peminjam
                      </span>
                      <p className="font-bold text-slate-800">{item.borrowerName}</p>
                      <p className="text-[11px] text-blue-600 font-semibold">{item.division}</p>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        {isRoom ? <DoorOpen size={12} /> : <Car size={12} />}
                        {isRoom ? 'Ruangan' : 'Kendaraan'}
                      </span>
                      <p className="font-bold text-slate-800">{item.facilityName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{item.facilityMeta}</p>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Calendar size={12} /> Jadwal
                      </span>
                      <p className="font-semibold text-slate-800">
                        {item.startDate} ({item.startTime})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        s/d {isRoom ? item.endTime : `${item.endDate} (${item.endTime})`}
                      </p>
                    </div>

                    <div className="space-y-0.5">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        {isRoom ? <Users size={12} /> : <MapPin size={12} />}
                        {isRoom ? 'Agenda Rapat' : 'Tujuan'}
                      </span>
                      <p className="font-medium text-slate-800 leading-snug">{item.destinationOrAgenda}</p>
                      <p className="text-[11px] text-slate-500">{item.participantsOrDriver}</p>
                    </div>
                  </div>

                  {canCancelItem(item) && (
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] text-slate-400">
                        {item.status === 'Menunggu'
                          ? 'Belum diproses Admin — dapat dibatalkan kapan saja.'
                          : 'Belum dimulai — dapat dibatalkan agar slot tersedia kembali.'}
                      </span>
                      <button
                        type="button"
                        disabled={cancellingId === `${item.category}-${item.id}`}
                        onClick={() => handleCancelBooking(item)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <XCircle size={14} />
                        <span>
                          {cancellingId === `${item.category}-${item.id}`
                            ? 'Membatalkan...'
                            : 'Batalkan Pengajuan'}
                        </span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <BottomNav items={navItems} />
    </div>
  );
}
