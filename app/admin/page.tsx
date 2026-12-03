'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Car,
  DoorOpen,
  Search,
  FileText,
  AlertCircle,
  Check,
  X,
  LogOut,
  FileSpreadsheet,
  Trash2,
  Users,
  ClipboardCheck,
  Archive,
  SlidersHorizontal,
  ChevronDown,
  MessageCircle,
} from 'lucide-react';
import { getSession, clearSession } from '../lib/auth';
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

type AdminBookingStatus = 'Menunggu' | 'Disetujui' | 'Selesai' | 'Ditolak' | 'Dibatalkan';

interface ApiCarBooking {
  id: string;
  user_id?: string | null;
  borrower_name: string;
  nip?: string;
  division?: string;
  phone?: string;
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
  status: AdminBookingStatus;
  request_date?: string;
  notes?: string;
}

interface ApiRoomBooking {
  id: string;
  user_id?: string | null;
  borrower_name: string;
  nip?: string;
  division?: string;
  phone?: string;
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
  status: AdminBookingStatus;
  request_date?: string;
}

interface ApiUser {
  id: string;
  username: string;
  name: string;
  nip?: string;
  division?: string;
  phone?: string;
  role: string;
  status?: string;
}

export interface AdminReservation {
  id: string;
  category: 'Mobil Dinas' | 'Ruangan Rapat';
  userId?: string | null;
  borrowerName: string;
  nip: string;
  division: string;
  phone: string;
  facilityName: string;
  facilityMeta: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  duration: string;
  destinationOrAgenda: string;
  purposeOrNotes: string;
  driverOrParticipants: string;
  status: AdminBookingStatus;
  requestDate: string;
  requestTimestamp: number;
}

function normalizeWhatsAppPhone(phone?: string): string | null {
  if (!phone || phone.trim() === '-') return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

function buildWhatsAppNotifyUrl(
  item: AdminReservation,
  statusOverride?: AdminBookingStatus
): string | null {
  const waPhone = normalizeWhatsAppPhone(item.phone);
  if (!waPhone) return null;

  const status = statusOverride || item.status;
  const isRoom = item.category === 'Ruangan Rapat';
  const facilityLine = isRoom
    ? item.facilityName
    : `${item.facilityName} (${item.facilityMeta})`;
  const timeLine =
    item.endTime && item.endTime !== '-'
      ? `${item.startTime} - ${item.endTime} WITA`
      : `${item.startTime} WITA`;
  const agendaLabel = isRoom ? 'Agenda Rapat' : 'Tujuan';

  let message = '';
  if (status === 'Disetujui') {
    message = [
      `Halo *${item.borrowerName}*,`,
      `Pengajuan peminjaman *${item.category}* Anda di PLORA telah *DISETUJUI*.`,
      '',
      `• No. Reservasi: ${item.id}`,
      `• Fasilitas: ${facilityLine}`,
      `• Tanggal: ${item.startDate}`,
      `• Waktu: ${timeLine}`,
      `• ${agendaLabel}: ${item.destinationOrAgenda}`,
      '',
      'Terima kasih.',
      'Admin PLORA — PT Pelindo (Persero) Sub Regional Kalimantan',
    ].join('\n');
  } else if (status === 'Ditolak') {
    message = [
      `Halo *${item.borrowerName}*,`,
      `Mohon maaf, pengajuan peminjaman *${item.category}* Anda di PLORA saat ini *DITOLAK*.`,
      '',
      `• No. Reservasi: ${item.id}`,
      `• Fasilitas: ${facilityLine}`,
      `• Tanggal: ${item.startDate} (${timeLine})`,
      `• ${agendaLabel}: ${item.destinationOrAgenda}`,
      '',
      'Silakan hubungi Admin atau ajukan ulang jadwal lainnya. Terima kasih.',
      'Admin PLORA — PT Pelindo (Persero) Sub Regional Kalimantan',
    ].join('\n');
  } else {
    message = [
      `Halo *${item.borrowerName}*,`,
      `Status peminjaman *${item.category}* (${facilityLine}) No. *${item.id}* telah diperbarui menjadi *${status.toUpperCase()}*.`,
      '',
      'Terima kasih telah menggunakan PLORA.',
    ].join('\n');
  }

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

export default function AdminPage() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [adminTab, setAdminTab] = useState<'persetujuan' | 'archive' | 'user'>('persetujuan');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | 'Mobil Dinas' | 'Ruangan Rapat'>('Semua');
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<'Semua' | AdminBookingStatus>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [periodMode, setPeriodMode] = useState<PeriodFilterMode>('all');
  const [periodMonth, setPeriodMonth] = useState<string>(() => getCurrentMonthValue());
  const [periodStart, setPeriodStart] = useState<string>('');
  const [periodEnd, setPeriodEnd] = useState<string>('');

  const [reservations, setReservations] = useState<AdminReservation[]>([]);
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [selectedDetail, setSelectedDetail] = useState<AdminReservation | null>(null);
  const [alertMessage, setAlertMessage] = useState<{
    type: 'success' | 'danger';
    text: string;
    waUrl?: string | null;
    waBorrower?: string;
  } | null>(null);

  const showAlert = (
    type: 'success' | 'danger',
    text: string,
    waUrl?: string | null,
    waBorrower?: string
  ) => {
    setAlertMessage({ type, text, waUrl, waBorrower });
  };

  const fetchAllData = useCallback(async () => {
    try {
      const [carRes, roomRes, userRes] = await Promise.all([
        fetch('/api/peminjaman'),
        fetch('/api/room-bookings'),
        fetch('/api/users'),
      ]);
      const [carJson, roomJson, userJson] = await Promise.all([
        carRes.json(),
        roomRes.json(),
        userRes.json(),
      ]);

      const merged: AdminReservation[] = [];

      if (Array.isArray(carJson.peminjaman)) {
        for (const p of carJson.peminjaman as ApiCarBooking[]) {
          merged.push({
            id: p.id,
            category: 'Mobil Dinas',
            userId: p.user_id,
            borrowerName: p.borrower_name,
            nip: p.nip || '-',
            division: p.division || '-',
            phone: p.phone || '-',
            facilityName: p.car_name,
            facilityMeta: p.plate_number,
            startDate: p.start_date,
            startTime: p.start_time || '-',
            endDate: p.end_date || '-',
            endTime: p.end_time || '-',
            duration: p.duration || '-',
            destinationOrAgenda: p.destination,
            purposeOrNotes: p.purpose || '-',
            driverOrParticipants: p.driver_option || 'Saya Sendiri',
            status: p.status,
            requestDate: p.request_date ? new Date(p.request_date).toLocaleString('id-ID') : 'Terbaru',
            requestTimestamp: p.request_date ? new Date(p.request_date).getTime() : 0,
          });
        }
      }

      if (Array.isArray(roomJson.bookings)) {
        for (const b of roomJson.bookings as ApiRoomBooking[]) {
          merged.push({
            id: b.id,
            category: 'Ruangan Rapat',
            userId: b.user_id,
            borrowerName: b.borrower_name,
            nip: b.nip || '-',
            division: b.division || '-',
            phone: b.phone || '-',
            facilityName: b.room_name,
            facilityMeta: b.location || 'Ruang Rapat',
            startDate: b.start_date,
            startTime: b.start_time,
            endDate: b.end_date || b.start_date,
            endTime: b.end_time,
            duration: b.duration || '-',
            destinationOrAgenda: b.agenda,
            purposeOrNotes: b.notes || '-',
            driverOrParticipants: `${b.participants || 1} Peserta`,
            status: b.status,
            requestDate: b.request_date ? new Date(b.request_date).toLocaleString('id-ID') : 'Terbaru',
            requestTimestamp: b.request_date ? new Date(b.request_date).getTime() : 0,
          });
        }
      }

      merged.sort((a, b) => b.requestTimestamp - a.requestTimestamp);
      setReservations(merged);

      if (Array.isArray(userJson.users)) {
        setUsers(userJson.users as ApiUser[]);
      }
    } catch (e) {
      console.error('Failed to load admin data:', e);
    }
  }, []);

  useEffect(() => {
    const session = getSession();
    if (!session || (session.role !== 'Admin' && session.role !== 'Superadmin')) {
      router.replace('/login');
      return;
    }

    const timer = setTimeout(() => {
      setIsAuthorized(true);
      void fetchAllData();
    }, 0);

    return () => clearTimeout(timer);
  }, [router, fetchAllData]);

  const handleLogout = () => {
    clearSession();
    router.replace('/login');
  };

  const updateReservationStatus = async (
    item: AdminReservation,
    nextStatus: 'Disetujui' | 'Ditolak' | 'Selesai'
  ) => {
    const endpoint =
      item.category === 'Mobil Dinas'
        ? `/api/peminjaman/${item.id}`
        : `/api/room-bookings/${item.id}`;

    try {
      const res = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!res.ok) {
        showAlert('danger', `Gagal memperbarui status ${item.id}.`);
        return;
      }

      setReservations((prev) =>
        prev.map((r) =>
          r.id === item.id && r.category === item.category ? { ...r, status: nextStatus } : r
        )
      );
      if (selectedDetail && selectedDetail.id === item.id && selectedDetail.category === item.category) {
        setSelectedDetail({ ...selectedDetail, status: nextStatus });
      }

      const waUrl = buildWhatsAppNotifyUrl(item, nextStatus);

      if (nextStatus === 'Disetujui') {
        showAlert(
          'success',
          `Pengajuan ${item.id} (${item.facilityName}) DISETUJUI.`,
          waUrl,
          item.borrowerName
        );
      } else if (nextStatus === 'Ditolak') {
        showAlert(
          'danger',
          `Pengajuan ${item.id} (${item.facilityName}) DITOLAK.`,
          waUrl,
          item.borrowerName
        );
      } else {
        showAlert(
          'success',
          `Peminjaman ${item.facilityName} (${item.id}) telah SELESAI.`,
          waUrl,
          item.borrowerName
        );
      }
    } catch {
      showAlert('danger', 'Terjadi kesalahan jaringan saat memperbarui status.');
    }
  };

  const handleDeleteReservation = async (item: AdminReservation) => {
    if (!confirm(`Hapus data reservasi ${item.id} (${item.facilityName})?`)) return;
    const endpoint =
      item.category === 'Mobil Dinas'
        ? `/api/peminjaman/${item.id}`
        : `/api/room-bookings/${item.id}`;

    try {
      const res = await fetch(endpoint, { method: 'DELETE' });
      if (!res.ok) {
        showAlert('danger', 'Gagal menghapus data reservasi.');
        return;
      }
      setReservations((prev) =>
        prev.filter((r) => !(r.id === item.id && r.category === item.category))
      );
      if (selectedDetail && selectedDetail.id === item.id) setSelectedDetail(null);
      showAlert('success', `Data reservasi ${item.id} berhasil dihapus.`);
    } catch {
      showAlert('danger', 'Terjadi kesalahan saat menghapus data.');
    }
  };

  const handleClearHistory = async () => {
    if (reservations.length === 0) {
      alert('Tidak ada data riwayat untuk dihapus.');
      return;
    }
    if (
      !confirm(
        'Hapus SEMUA riwayat peminjaman mobil & ruangan rapat? Tindakan ini tidak dapat dibatalkan.'
      )
    ) {
      return;
    }
    try {
      const [r1, r2] = await Promise.all([
        fetch('/api/peminjaman', { method: 'DELETE' }),
        fetch('/api/room-bookings', { method: 'DELETE' }),
      ]);
      if (!r1.ok || !r2.ok) {
        showAlert('danger', 'Sebagian data gagal dihapus.');
        return;
      }
      setReservations([]);
      setSelectedDetail(null);
      showAlert('success', 'Seluruh riwayat peminjaman berhasil dibersihkan.');
    } catch {
      showAlert('danger', 'Terjadi kesalahan saat menghapus riwayat.');
    }
  };

  const stats = useMemo(() => {
    const pending = reservations.filter((r) => r.status === 'Menunggu').length;
    const approved = reservations.filter((r) => r.status === 'Disetujui').length;
    const completed = reservations.filter((r) => r.status === 'Selesai').length;
    const rejected = reservations.filter((r) => r.status === 'Ditolak').length;
    return { pending, approved, completed, rejected };
  }, [reservations]);

  const approvalList = useMemo(
    () =>
      reservations.filter((r) => {
        const matchCat = categoryFilter === 'Semua' || r.category === categoryFilter;
        return matchCat && (r.status === 'Menunggu' || r.status === 'Disetujui');
      }),
    [reservations, categoryFilter]
  );

  const archiveList = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return reservations.filter((r) => {
      const matchCat = categoryFilter === 'Semua' || r.category === categoryFilter;
      const matchStatus = archiveStatusFilter === 'Semua' || r.status === archiveStatusFilter;
      const matchPeriod = matchesPeriodFilter(
        r.startDate,
        periodMode,
        periodMonth,
        periodStart,
        periodEnd
      );
      const matchSearch =
        !q ||
        r.id.toLowerCase().includes(q) ||
        r.borrowerName.toLowerCase().includes(q) ||
        r.facilityName.toLowerCase().includes(q) ||
        r.facilityMeta.toLowerCase().includes(q) ||
        r.destinationOrAgenda.toLowerCase().includes(q);
      return matchCat && matchStatus && matchPeriod && matchSearch;
    });
  }, [
    reservations,
    categoryFilter,
    archiveStatusFilter,
    searchQuery,
    periodMode,
    periodMonth,
    periodStart,
    periodEnd,
  ]);

  const periodInfo = useMemo(
    () => formatPeriodInfo(periodMode, periodMonth, periodStart, periodEnd),
    [periodMode, periodMonth, periodStart, periodEnd]
  );

  const toExportItems = (list: AdminReservation[]): ExportItem[] =>
    list.map((r) => ({
      id: r.id,
      category: r.category,
      borrowerName: r.borrowerName,
      nip: r.nip,
      division: r.division,
      phone: r.phone,
      carName: r.facilityName,
      plateNumber: r.facilityMeta,
      startDate: r.startDate,
      startTime: r.startTime,
      endDate: r.endDate,
      endTime: r.endTime,
      duration: r.duration,
      destination: r.destinationOrAgenda,
      purpose: r.purposeOrNotes,
      driverOption: r.driverOrParticipants,
      status: r.status,
      requestDate: r.requestDate,
    }));

  const navItems: BottomNavItem[] = [
    {
      id: 'persetujuan',
      label: 'Persetujuan',
      icon: <ClipboardCheck size={19} />,
      active: adminTab === 'persetujuan',
      badge: stats.pending,
      onClick: () => {
        setAdminTab('persetujuan');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      id: 'archive',
      label: 'Arsip',
      icon: <Archive size={19} />,
      active: adminTab === 'archive',
      onClick: () => {
        setAdminTab('archive');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      id: 'user',
      label: 'Pegawai',
      icon: <Users size={19} />,
      active: adminTab === 'user',
      onClick: () => {
        setAdminTab('user');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      id: 'logout',
      label: 'Keluar',
      icon: <LogOut size={19} />,
      danger: true,
      onClick: handleLogout,
    },
  ];

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#eaf4fd] flex items-center justify-center text-xs font-semibold text-slate-500">
        Memeriksa akses Admin...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#eaf4fd] text-slate-900 font-sans pb-28 pt-5 px-4 sm:px-6 lg:px-10">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs">
          <div>
            <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Admin Panel</p>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Persetujuan Mobil & Ruang Rapat
            </h1>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold cursor-pointer"
          >
            <LogOut size={15} />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </header>

        {/* Alert Toast + 1-Click WhatsApp Notification */}
        {alertMessage && (
          <div
            className={`p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-bold border shadow-xs ${
              alertMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {alertMessage.type === 'success' ? (
                <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle size={17} className="text-red-600 shrink-0" />
              )}
              <span>{alertMessage.text}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {alertMessage.waUrl && (
                <a
                  href={alertMessage.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
                >
                  <MessageCircle size={14} />
                  <span>Kirim Info ke WA {alertMessage.waBorrower || 'Peminjam'}</span>
                </a>
              )}
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => setAlertMessage(null)}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        {/* Stats Cards (2x2 on mobile, 4-col on desktop) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock size={18} />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-medium">Menunggu</p>
              <p className="text-lg font-extrabold text-slate-900">{stats.pending}</p>
            </div>
          </div>
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 size={18} />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-medium">Disetujui</p>
              <p className="text-lg font-extrabold text-slate-900">{stats.approved}</p>
            </div>
          </div>
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Car size={18} />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-medium">Selesai</p>
              <p className="text-lg font-extrabold text-slate-900">{stats.completed}</p>
            </div>
          </div>
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <XCircle size={18} />
            </div>
            <div>
              <p className="text-[11px] text-slate-400 font-medium">Ditolak</p>
              <p className="text-lg font-extrabold text-slate-900">{stats.rejected}</p>
            </div>
          </div>
        </div>

        {/* Category Filter for Persetujuan & Archive */}
        {adminTab !== 'user' && (
          <div className="bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs grid grid-cols-3 gap-1 max-w-md">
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
                onClick={() => setCategoryFilter(cat.value)}
                className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  categoryFilter === cat.value
                    ? 'bg-[#00529c] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat.value === 'Mobil Dinas' && <Car size={13} className="shrink-0" />}
                {cat.value === 'Ruangan Rapat' && <DoorOpen size={13} className="shrink-0" />}
                <span className="sm:hidden">{cat.shortLabel}</span>
                <span className="hidden sm:inline">{cat.fullLabel}</span>
              </button>
            ))}
          </div>
        )}

        {/* ================= TAB 1: PERSETUJUAN ================= */}
        {adminTab === 'persetujuan' && (
          <section className="space-y-3.5">
            <h2 className="text-base font-extrabold text-slate-900">
              Pengajuan Aktif ({approvalList.length})
            </h2>

            {approvalList.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 text-center border border-slate-200/80 space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                  <Check size={24} strokeWidth={3} />
                </div>
                <p className="text-sm font-bold text-slate-800">Semua Pengajuan Sudah Ditangani</p>
                <p className="text-xs text-slate-400">
                  Tidak ada peminjaman mobil atau ruangan rapat yang menunggu saat ini.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {approvalList.map((req) => {
                  const isRoom = req.category === 'Ruangan Rapat';
                  return (
                    <article
                      key={`${req.category}-${req.id}`}
                      className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs space-y-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-bold border ${
                                isRoom
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                              }`}
                            >
                              {isRoom ? <DoorOpen size={12} /> : <Car size={12} />}
                              {req.category}
                            </span>
                            <span className="font-mono text-xs font-bold text-slate-700">{req.id}</span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                                req.status === 'Menunggu'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {req.status === 'Menunggu' ? 'Menunggu' : 'Disetujui / Aktif'}
                            </span>
                          </div>
                          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                            {req.facilityName}{' '}
                            <span className="text-xs font-mono text-blue-600 font-bold">
                              • {req.facilityMeta}
                            </span>
                          </h3>
                        </div>
                        <span className="text-[11px] text-slate-400">{req.requestDate}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-400 block">Peminjam</span>
                          <p className="font-bold text-slate-800">{req.borrowerName}</p>
                          <p className="text-[11px] text-blue-600 font-semibold">{req.division}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">Jadwal</span>
                          <p className="font-bold text-slate-800">
                            {req.startDate} ({req.startTime}
                            {isRoom ? ` - ${req.endTime}` : ''})
                          </p>
                          <p className="text-[11px] text-slate-500">{req.duration}</p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">
                            {isRoom ? 'Agenda Rapat' : 'Tujuan'}
                          </span>
                          <p className="font-semibold text-slate-800 line-clamp-2">
                            {req.destinationOrAgenda}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 block">
                            {isRoom ? 'Peserta & Catatan' : 'Keperluan & Pengemudi'}
                          </span>
                          <p className="font-semibold text-slate-700">{req.driverOrParticipants}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-1">{req.purposeOrNotes}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setSelectedDetail(req)}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                        >
                          Detail
                        </button>

                        {req.status === 'Menunggu' ? (
                          <>
                            <button
                              type="button"
                              onClick={() => updateReservationStatus(req, 'Ditolak')}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold cursor-pointer"
                            >
                              <X size={14} strokeWidth={3} />
                              <span>Tolak</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => updateReservationStatus(req, 'Disetujui')}
                              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                            >
                              <Check size={14} strokeWidth={3} />
                              <span>Setujui</span>
                            </button>
                          </>
                        ) : (
                          <>
                            {buildWhatsAppNotifyUrl(req) && (
                              <a
                                href={buildWhatsAppNotifyUrl(req) || '#'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold"
                              >
                                <MessageCircle size={14} />
                                <span>Info WA</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => updateReservationStatus(req, 'Selesai')}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                            >
                              <Check size={14} strokeWidth={3} />
                              <span>Tandai Selesai</span>
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 2: ARCHIVE ================= */}
        {adminTab === 'archive' && (
          <section className="space-y-4">
            {/* Search, Status Filter Dropdown & Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-1 sm:max-w-lg">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari ID, peminjam, fasilitas, agenda..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="relative shrink-0">
                  <SlidersHorizontal
                    size={14}
                    className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                      archiveStatusFilter === 'Semua' ? 'text-slate-500' : 'text-blue-600'
                    }`}
                  />
                  <select
                    aria-label="Filter status arsip"
                    value={archiveStatusFilter}
                    onChange={(e) =>
                      setArchiveStatusFilter(e.target.value as 'Semua' | AdminBookingStatus)
                    }
                    className={`appearance-none pl-8 pr-8 py-2.5 rounded-xl text-xs font-bold border shadow-2xs cursor-pointer focus:outline-none focus:border-blue-500 transition-colors ${
                      archiveStatusFilter === 'Semua'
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
                      archiveStatusFilter === 'Semua' ? 'text-slate-400' : 'text-blue-600'
                    }`}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    exportToExcel(
                      toExportItems(archiveList),
                      'Riwayat_Peminjaman_Admin',
                      periodInfo.fileSuffix
                    )
                  }
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <FileSpreadsheet size={14} />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToPDF(
                      toExportItems(archiveList),
                      'Riwayat_Peminjaman_Admin',
                      'Laporan Rekapitulasi Mobil Dinas & Ruangan Rapat',
                      periodInfo.label,
                      periodInfo.fileSuffix
                    )
                  }
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <FileText size={14} />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearHistory}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Hapus Semua</span>
                </button>
              </div>
            </div>

            {/* Filter Periode (Bulan / Rentang Tanggal) untuk Rekap & Export */}
            <PeriodFilterBar
              mode={periodMode}
              monthValue={periodMonth}
              rangeStart={periodStart}
              rangeEnd={periodEnd}
              totalCount={archiveList.length}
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

            {/* Mobile Card List */}
            <div className="space-y-3 md:hidden">
              {archiveList.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center text-xs text-slate-400 border border-slate-200/80">
                  Tidak ada data peminjaman ditemukan.
                </div>
              ) : (
                archiveList.map((r) => (
                  <div
                    key={`${r.category}-${r.id}`}
                    className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-blue-700">{r.id}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {r.status}
                      </span>
                    </div>
                    <p className="font-extrabold text-slate-900">
                      {r.facilityName} <span className="text-slate-400 font-normal">({r.category})</span>
                    </p>
                    <p className="text-slate-600">
                      {r.borrowerName} • {r.division}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {r.startDate} ({r.startTime}) — {r.destinationOrAgenda}
                    </p>
                    <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setSelectedDetail(r)}
                        className="font-bold text-blue-600 cursor-pointer"
                      >
                        Detail
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReservation(r)}
                        className="font-bold text-rose-600 cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block bg-white rounded-2xl shadow-2xs border border-slate-200/80 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/70 text-slate-500">
                      <th className="py-3.5 px-4 font-semibold">Reservasi</th>
                      <th className="py-3.5 px-4 font-semibold">Peminjam</th>
                      <th className="py-3.5 px-4 font-semibold">Fasilitas</th>
                      <th className="py-3.5 px-4 font-semibold">Jadwal</th>
                      <th className="py-3.5 px-4 font-semibold">Tujuan / Agenda</th>
                      <th className="py-3.5 px-4 font-semibold text-center">Status</th>
                      <th className="py-3.5 px-4 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {archiveList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-400">
                          Tidak ada data peminjaman ditemukan.
                        </td>
                      </tr>
                    ) : (
                      archiveList.map((r) => (
                        <tr key={`${r.category}-${r.id}`} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-4">
                            <p className="font-mono font-bold text-slate-700">{r.id}</p>
                            <span className="text-[10px] font-bold text-blue-600">{r.category}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-slate-800">{r.borrowerName}</p>
                            <p className="text-[11px] text-slate-400">{r.division}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-800">{r.facilityName}</p>
                            <p className="text-[11px] text-slate-400 font-mono">{r.facilityMeta}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-slate-800">{r.startDate}</p>
                            <p className="text-[11px] text-blue-600 font-semibold">
                              {r.startTime}
                              {r.category === 'Ruangan Rapat' ? ` - ${r.endTime}` : ''}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 max-w-[200px] truncate text-slate-700">
                            {r.destinationOrAgenda}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                r.status === 'Menunggu'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : r.status === 'Disetujui'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : r.status === 'Selesai'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : r.status === 'Dibatalkan'
                                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                                  : 'bg-red-50 text-red-700 border-red-200'
                              }`}
                            >
                              {r.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedDetail(r)}
                              className="font-bold text-blue-600 hover:underline mr-3 cursor-pointer"
                            >
                              Detail
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteReservation(r)}
                              className="font-bold text-rose-600 hover:underline cursor-pointer"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ================= TAB 3: PEGAWAI ================= */}
        {adminTab === 'user' && (
          <section className="space-y-4">
            <h2 className="text-base font-extrabold text-slate-900">
              Daftar Pegawai & Pengguna ({users.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {users.map((u) => {
                const count = reservations.filter(
                  (r) =>
                    (r.userId && r.userId === u.id) ||
                    (u.division && r.division.toLowerCase() === u.division.toLowerCase())
                ).length;

                return (
                  <div
                    key={u.id}
                    className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                          {(u.name || u.username).charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">{u.name}</h3>
                          <p className="text-[11px] text-slate-400 font-mono">@{u.username}</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 uppercase">
                        {u.role}
                      </span>
                    </div>
                    <div className="pt-2.5 border-t border-slate-100 text-xs flex justify-between">
                      <span className="text-slate-500">{u.division || '-'}</span>
                      <span className="font-bold text-blue-600">{count}x Peminjaman</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Detail Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase">
                  {selectedDetail.category}
                </span>
                <h3 className="text-base font-extrabold text-slate-900">{selectedDetail.id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 p-3.5 rounded-xl">
                <p className="font-extrabold text-slate-900 text-sm">{selectedDetail.facilityName}</p>
                <p className="text-blue-600 font-mono font-bold">{selectedDetail.facilityMeta}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] text-slate-400 block">Peminjam</span>
                  <p className="font-bold text-slate-800">{selectedDetail.borrowerName}</p>
                  <p className="text-slate-500">{selectedDetail.division}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Kontak</span>
                  <p className="font-bold text-slate-800">{selectedDetail.phone}</p>
                  <p className="text-slate-500">{selectedDetail.driverOrParticipants}</p>
                </div>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">Jadwal</span>
                <p className="font-semibold text-slate-800">
                  {selectedDetail.startDate} ({selectedDetail.startTime}) s/d {selectedDetail.endDate} ({selectedDetail.endTime})
                </p>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">
                  {selectedDetail.category === 'Ruangan Rapat' ? 'Agenda & Catatan' : 'Tujuan & Keperluan'}
                </span>
                <p className="font-bold text-slate-800">{selectedDetail.destinationOrAgenda}</p>
                <p className="text-slate-600 mt-0.5">{selectedDetail.purposeOrNotes}</p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Tutup
              </button>
              {selectedDetail.status !== 'Menunggu' &&
                buildWhatsAppNotifyUrl(selectedDetail) && (
                  <a
                    href={buildWhatsAppNotifyUrl(selectedDetail) || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                  >
                    <MessageCircle size={14} />
                    <span>Kirim Info ke WA</span>
                  </a>
                )}
              {selectedDetail.status === 'Menunggu' && (
                <>
                  <button
                    type="button"
                    onClick={() => updateReservationStatus(selectedDetail, 'Ditolak')}
                    className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Tolak
                  </button>
                  <button
                    type="button"
                    onClick={() => updateReservationStatus(selectedDetail, 'Disetujui')}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Setujui
                  </button>
                </>
              )}
              {selectedDetail.status === 'Disetujui' && (
                <button
                  type="button"
                  onClick={() => updateReservationStatus(selectedDetail, 'Selesai')}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Tandai Selesai
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <BottomNav items={navItems} />
    </div>
  );
}
