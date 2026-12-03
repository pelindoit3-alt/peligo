'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { getSession, clearSession } from '../lib/auth';
import { CarData } from '../data/cars';
import { RoomData } from '../data/rooms';
import {
  Car,
  DoorOpen,
  Users,
  FileSpreadsheet,
  LogOut,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Search,
  X,
  ArrowUp,
  ArrowDown,
  AlertCircle,
  Upload,
  ArrowLeft,
  FileText,
  Menu,
  RefreshCw,
  Monitor,
} from 'lucide-react';
import {
  exportToExcel,
  exportToPDF,
  ExportItem,
  PeriodFilterMode,
  getCurrentMonthValue,
  matchesPeriodFilter,
  formatPeriodInfo,
} from '../lib/exportUtils';
import { getRoomDisplaySlug } from '../lib/roomSlug';
import PeriodFilterBar from '../components/PeriodFilterBar';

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

interface ApiUserRow {
  id: string;
  username: string;
  name: string;
  nip?: string;
  division?: string;
  phone?: string;
  role: 'Staff' | 'Admin' | 'Superadmin';
  status?: 'Aktif' | 'Nonaktif';
}

interface CombinedLogItem {
  id: string;
  category: 'Mobil Dinas' | 'Ruangan Rapat';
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
  detailInfo: string;
  extraInfo: string;
  status: string;
  requestDate: string;
  timestamp: number;
}

// Resize image cleanly (for room photos — preserves full interior photo without removing background)
function resizeImageFile(imageSrc: string, maxWidth = 1000): Promise<string> {
  if (!imageSrc) return Promise.resolve(imageSrc);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const origW = img.naturalWidth || img.width;
      const origH = img.naturalHeight || img.height;
      if (!origW || !origH) return resolve(imageSrc);
      let w = origW;
      let h = origH;
      if (w > maxWidth) {
        h = Math.round((h * maxWidth) / w);
        w = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(imageSrc);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/webp', 0.82));
    };
    img.onerror = () => resolve(imageSrc);
    img.src = imageSrc;
  });
}

// Background remover for car cutout photos
function removeImageBackground(imageSrc: string, tolerance = 60): Promise<string> {
  if (!imageSrc) return Promise.resolve(imageSrc);
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      const origWidth = img.naturalWidth || img.width;
      const origHeight = img.naturalHeight || img.height;
      if (origWidth === 0 || origHeight === 0) return resolve(imageSrc);

      const MAX_WIDTH = 800;
      let width = origWidth;
      let height = origHeight;
      if (width > MAX_WIDTH) {
        height = Math.round((height * MAX_WIDTH) / width);
        width = MAX_WIDTH;
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(imageSrc);

      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;

      const cornerIndices = [
        0,
        (width - 1) * 4,
        (height - 1) * width * 4,
        ((height - 1) * width + (width - 1)) * 4,
      ];

      if (cornerIndices.some((idx) => data[idx + 3] < 30)) {
        return resolve(canvas.toDataURL('image/png'));
      }

      const bgColors = cornerIndices.map((idx) => ({
        r: data[idx],
        g: data[idx + 1],
        b: data[idx + 2],
      }));

      const isBgColor = (r: number, g: number, b: number) =>
        bgColors.some(
          (bg) => Math.sqrt((r - bg.r) ** 2 + (g - bg.g) ** 2 + (b - bg.b) ** 2) < tolerance * 1.8
        );

      const visited = new Uint8Array(width * height);
      const queue: number[] = [];

      for (let x = 0; x < width; x++) {
        queue.push(x, (height - 1) * width + x);
      }
      for (let y = 0; y < height; y++) {
        queue.push(y * width, y * width + (width - 1));
      }

      let head = 0;
      while (head < queue.length) {
        const pixelIdx = queue[head++];
        if (visited[pixelIdx]) continue;
        visited[pixelIdx] = 1;
        const dataIdx = pixelIdx * 4;
        if (isBgColor(data[dataIdx], data[dataIdx + 1], data[dataIdx + 2])) {
          data[dataIdx + 3] = 0;
          const x = pixelIdx % width;
          const y = Math.floor(pixelIdx / width);
          if (x > 0 && !visited[pixelIdx - 1]) queue.push(pixelIdx - 1);
          if (x < width - 1 && !visited[pixelIdx + 1]) queue.push(pixelIdx + 1);
          if (y > 0 && !visited[pixelIdx - width]) queue.push(pixelIdx - width);
          if (y < height - 1 && !visited[pixelIdx + width]) queue.push(pixelIdx + width);
        }
      }

      ctx.putImageData(imageData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(imageSrc);
    img.src = imageSrc;
  });
}

type ActiveMenu = 'mobil' | 'ruangan' | 'users' | 'history';

export default function SuperadminPage() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>('mobil');

  // Data States
  const [cars, setCars] = useState<CarData[]>([]);
  const [rooms, setRooms] = useState<RoomData[]>([]);
  const [users, setUsers] = useState<ApiUserRow[]>([]);
  const [logs, setLogs] = useState<CombinedLogItem[]>([]);

  // Filter / Search States
  const [carSearch, setCarSearch] = useState('');
  const [roomSearch, setRoomSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [logCategoryFilter, setLogCategoryFilter] = useState<'Semua' | 'Mobil Dinas' | 'Ruangan Rapat'>('Semua');
  const [logPeriodMode, setLogPeriodMode] = useState<PeriodFilterMode>('all');
  const [logPeriodMonth, setLogPeriodMonth] = useState<string>(() => getCurrentMonthValue());
  const [logPeriodStart, setLogPeriodStart] = useState<string>('');
  const [logPeriodEnd, setLogPeriodEnd] = useState<string>('');

  // Toast & Image Processing
  const [toast, setToast] = useState<{ type: 'success' | 'danger'; message: string } | null>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  // Car Form State
  const [carSubView, setCarSubView] = useState<'list' | 'form'>('list');
  const [editingCarId, setEditingCarId] = useState<string | null>(null);
  const [carFormData, setCarFormData] = useState<CarData>({
    id: '',
    name: '',
    plateNumber: '',
    image: '',
    type: 'SUV',
    transmission: 'Automatic',
    fuel: 'Bensin',
    status: 'Tersedia',
  });

  // Room Form State
  const [roomSubView, setRoomSubView] = useState<'list' | 'form'>('list');
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [roomFormData, setRoomFormData] = useState<RoomData>({
    id: '',
    name: '',
    location: '',
    capacity: 15,
    facilities: 'Smart TV, Proyektor, AC, WiFi',
    image: '/image/ruang-rapat-1.svg',
    status: 'Tersedia',
  });

  // User Modal State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [userFormRole, setUserFormRole] = useState<'Staff' | 'Admin' | 'Superadmin'>('Staff');
  const [userDivisionInput, setUserDivisionInput] = useState('');
  const [userNameInput, setUserNameInput] = useState('');
  const [userPasswordInput, setUserPasswordInput] = useState('');
  const [userConfirmPasswordInput, setUserConfirmPasswordInput] = useState('');

  const showToast = (message: string, type: 'success' | 'danger' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const refreshCars = useCallback(async () => {
    try {
      const res = await fetch('/api/cars');
      const json = await res.json();
      if (Array.isArray(json.cars)) {
        setCars(
          (json.cars as ApiCarRow[]).map((c) => ({
            id: c.id,
            name: c.name,
            plateNumber: c.plate_number,
            image: c.image || '/image/DA 1150 NF.png',
            type: c.type || 'SUV',
            transmission: c.transmission || 'Automatic',
            fuel: c.fuel || 'Bensin',
            status: c.status || 'Tersedia',
          }))
        );
      }
    } catch (e) {
      console.error('Failed to load cars:', e);
    }
  }, []);

  const refreshRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      const json = await res.json();
      if (Array.isArray(json.rooms)) {
        setRooms(
          (json.rooms as ApiRoomRow[]).map((r) => ({
            id: r.id,
            name: r.name,
            location: r.location || '',
            capacity: Number(r.capacity) || 10,
            facilities: r.facilities || '-',
            image: r.image || '/image/ruang-rapat-1.svg',
            status: r.status || 'Tersedia',
            displayOrder: r.display_order,
          }))
        );
      }
    } catch (e) {
      console.error('Failed to load rooms:', e);
    }
  }, []);

  const refreshUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/users');
      const json = await res.json();
      if (Array.isArray(json.users)) {
        setUsers(json.users as ApiUserRow[]);
      }
    } catch (e) {
      console.error('Failed to load users:', e);
    }
  }, []);

  const refreshLogs = useCallback(async () => {
    try {
      const [carRes, roomRes] = await Promise.all([
        fetch('/api/peminjaman'),
        fetch('/api/room-bookings'),
      ]);
      const [carJson, roomJson] = await Promise.all([carRes.json(), roomRes.json()]);
      const combined: CombinedLogItem[] = [];

      if (Array.isArray(carJson.peminjaman)) {
        for (const p of carJson.peminjaman as Record<string, string | undefined>[]) {
          combined.push({
            id: p.id || '-',
            category: 'Mobil Dinas',
            borrowerName: p.borrower_name || '-',
            nip: p.nip || '-',
            division: p.division || '-',
            phone: p.phone || '-',
            facilityName: p.car_name || '-',
            facilityMeta: p.plate_number || '-',
            startDate: p.start_date || '-',
            startTime: p.start_time || '-',
            endDate: p.end_date || '-',
            endTime: p.end_time || '-',
            duration: p.duration || '-',
            destinationOrAgenda: p.destination || '-',
            detailInfo: p.purpose || '-',
            extraInfo: p.driver_option || 'Saya Sendiri',
            status: p.status || 'Menunggu',
            requestDate: p.request_date ? new Date(p.request_date).toLocaleString('id-ID') : '-',
            timestamp: p.request_date ? new Date(p.request_date).getTime() : 0,
          });
        }
      }

      if (Array.isArray(roomJson.bookings)) {
        for (const b of roomJson.bookings as Record<string, string | number | undefined>[]) {
          combined.push({
            id: String(b.id || '-'),
            category: 'Ruangan Rapat',
            borrowerName: String(b.borrower_name || '-'),
            nip: String(b.nip || '-'),
            division: String(b.division || '-'),
            phone: String(b.phone || '-'),
            facilityName: String(b.room_name || '-'),
            facilityMeta: String(b.location || 'Ruang Rapat'),
            startDate: String(b.start_date || '-'),
            startTime: String(b.start_time || '-'),
            endDate: String(b.end_date || b.start_date || '-'),
            endTime: String(b.end_time || '-'),
            duration: String(b.duration || '-'),
            destinationOrAgenda: String(b.agenda || '-'),
            detailInfo: String(b.notes || '-'),
            extraInfo: `${b.participants || 1} Peserta`,
            status: String(b.status || 'Menunggu'),
            requestDate: b.request_date ? new Date(String(b.request_date)).toLocaleString('id-ID') : '-',
            timestamp: b.request_date ? new Date(String(b.request_date)).getTime() : 0,
          });
        }
      }

      combined.sort((a, b) => b.timestamp - a.timestamp);
      setLogs(combined);
    } catch (e) {
      console.error('Failed to load logs:', e);
    }
  }, []);

  useEffect(() => {
    const session = getSession();
    if (!session || session.role !== 'Superadmin') {
      router.replace('/login');
      return;
    }

    const timer = setTimeout(() => {
      setIsAuthorized(true);
      void refreshCars();
      void refreshRooms();
      void refreshUsers();
      void refreshLogs();
    }, 0);

    return () => clearTimeout(timer);
  }, [router, refreshCars, refreshRooms, refreshUsers, refreshLogs]);

  const handleLogout = () => {
    clearSession();
    router.replace('/login');
  };

  // ================= CAR HANDLERS =================
  const handleOpenCarForm = (car?: CarData) => {
    if (car) {
      setEditingCarId(car.id);
      setCarFormData({ ...car });
    } else {
      setEditingCarId(null);
      setCarFormData({
        id: '',
        name: '',
        plateNumber: '',
        image: '',
        type: 'SUV',
        transmission: 'Automatic',
        fuel: 'Bensin',
        status: 'Tersedia',
      });
    }
    setCarSubView('form');
  };

  const handleCarImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingImage(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const raw = ev.target?.result as string;
      if (raw) {
        const cleaned = await removeImageBackground(raw, 60);
        setCarFormData((prev) => ({ ...prev, image: cleaned }));
        showToast('Foto mobil berhasil diproses!');
      }
      setIsProcessingImage(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCar = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingCarId ? `/api/cars/${editingCarId}` : '/api/cars';
      const method = editingCarId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: carFormData.name,
          plate_number: carFormData.plateNumber,
          image: carFormData.image,
          type: carFormData.type,
          transmission: carFormData.transmission,
          fuel: carFormData.fuel,
          status: carFormData.status,
        }),
      });
      if (!res.ok) {
        showToast('Gagal menyimpan data mobil', 'danger');
        return;
      }
      showToast(editingCarId ? 'Data mobil diperbarui!' : 'Mobil baru ditambahkan!');
      await refreshCars();
      setCarSubView('list');
    } catch {
      showToast('Terjadi kesalahan server', 'danger');
    }
  };

  const handleDeleteCar = async (id: string, name: string) => {
    if (!confirm(`Hapus mobil ${name}?`)) return;
    const res = await fetch(`/api/cars/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast(`Mobil ${name} dihapus!`, 'danger');
      await refreshCars();
    }
  };

  const handleMoveCar = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= cars.length) return;
    const next = [...cars];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCars(next);
    await Promise.all(
      next.map((c, idx) =>
        fetch(`/api/cars/${c.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ display_order: idx + 1 }),
        })
      )
    );
    showToast('Urutan tampilan mobil diperbarui!');
  };

  // ================= ROOM HANDLERS =================
  const handleOpenRoomForm = (room?: RoomData) => {
    if (room) {
      setEditingRoomId(room.id);
      setRoomFormData({ ...room });
    } else {
      setEditingRoomId(null);
      setRoomFormData({
        id: '',
        name: '',
        location: '',
        capacity: 15,
        facilities: 'Smart TV, Proyektor, AC, WiFi',
        image: '/image/ruang-rapat-1.svg',
        status: 'Tersedia',
      });
    }
    setRoomSubView('form');
  };

  const handleRoomImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingImage(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const raw = ev.target?.result as string;
      if (raw) {
        const resized = await resizeImageFile(raw, 1000);
        setRoomFormData((prev) => ({ ...prev, image: resized }));
        showToast('Foto ruangan berhasil diupload!');
      }
      setIsProcessingImage(false);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingRoomId ? `/api/rooms/${editingRoomId}` : '/api/rooms';
      const method = editingRoomId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roomFormData.name,
          location: roomFormData.location,
          capacity: Number(roomFormData.capacity) || 10,
          facilities: roomFormData.facilities,
          image: roomFormData.image,
          status: roomFormData.status,
        }),
      });
      if (!res.ok) {
        showToast('Gagal menyimpan ruangan rapat', 'danger');
        return;
      }
      showToast(editingRoomId ? 'Data ruangan rapat diperbarui!' : 'Ruangan rapat baru ditambahkan!');
      await refreshRooms();
      setRoomSubView('list');
    } catch {
      showToast('Terjadi kesalahan server', 'danger');
    }
  };

  const handleDeleteRoom = async (id: string, name: string) => {
    if (!confirm(`Hapus ruangan ${name}?`)) return;
    const res = await fetch(`/api/rooms/${id}`, { method: 'DELETE' });
    if (res.ok) {
      showToast(`Ruangan ${name} dihapus!`, 'danger');
      await refreshRooms();
    }
  };

  const handleMoveRoom = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= rooms.length) return;
    const next = [...rooms];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setRooms(next);
    await Promise.all(
      next.map((r, idx) =>
        fetch(`/api/rooms/${r.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ display_order: idx + 1 }),
        })
      )
    );
    showToast('Urutan tampilan ruangan diperbarui!');
  };

  // ================= USER HANDLERS =================
  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (userPasswordInput !== userConfirmPasswordInput) {
      showToast('Konfirmasi password tidak cocok!', 'danger');
      return;
    }

    let finalUsername = '';
    let finalName = '';
    let finalDivision = '';

    if (userFormRole === 'Staff') {
      if (!userDivisionInput.trim()) return;
      finalDivision = userDivisionInput.trim();
      finalUsername = finalDivision;
      finalName = `Staff - ${finalDivision}`;
    } else {
      if (!userNameInput.trim()) return;
      finalName = userNameInput.trim();
      finalUsername = finalName.toLowerCase().replace(/\s+/g, '_');
      finalDivision = userFormRole === 'Admin' ? 'Admin Pool' : 'Divisi IT & Master';
    }

    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: finalUsername,
          password_hash: userPasswordInput,
          name: finalName,
          division: finalDivision,
          role: userFormRole,
        }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        showToast(json.error || 'Gagal menambahkan user', 'danger');
        return;
      }
      showToast(`User ${finalName} (${userFormRole}) ditambahkan!`);
      await refreshUsers();
      setIsUserModalOpen(false);
    } catch {
      showToast('Terjadi kesalahan saat menambahkan user', 'danger');
    }
  };

  const handleDeleteUser = async (id: string, name: string) => {
    if (!confirm(`Hapus user ${name}?`)) return;
    const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
    const json = await res.json();
    if (!res.ok || json.error) {
      showToast(json.error || 'Gagal menghapus user', 'danger');
      return;
    }
    showToast(`User ${name} dihapus!`, 'danger');
    await refreshUsers();
  };

  const filteredCars = cars.filter(
    (c) =>
      c.name.toLowerCase().includes(carSearch.toLowerCase()) ||
      c.plateNumber.toLowerCase().includes(carSearch.toLowerCase())
  );

  const filteredRooms = rooms.filter(
    (r) =>
      r.name.toLowerCase().includes(roomSearch.toLowerCase()) ||
      r.location.toLowerCase().includes(roomSearch.toLowerCase())
  );

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
      (u.division || '').toLowerCase().includes(userSearch.toLowerCase())
  );

  const filteredLogs = logs.filter((l) => {
    const matchCat = logCategoryFilter === 'Semua' || l.category === logCategoryFilter;
    const matchPeriod = matchesPeriodFilter(
      l.startDate,
      logPeriodMode,
      logPeriodMonth,
      logPeriodStart,
      logPeriodEnd
    );
    return matchCat && matchPeriod;
  });

  const logPeriodInfo = formatPeriodInfo(
    logPeriodMode,
    logPeriodMonth,
    logPeriodStart,
    logPeriodEnd
  );

  const toExportItems = (list: CombinedLogItem[]): ExportItem[] =>
    list.map((l) => ({
      id: l.id,
      category: l.category,
      borrowerName: l.borrowerName,
      nip: l.nip,
      division: l.division,
      phone: l.phone,
      carName: l.facilityName,
      plateNumber: l.facilityMeta,
      startDate: l.startDate,
      startTime: l.startTime,
      endDate: l.endDate,
      endTime: l.endTime,
      duration: l.duration,
      destination: l.destinationOrAgenda,
      purpose: l.detailInfo,
      driverOption: l.extraInfo,
      status: l.status,
      requestDate: l.requestDate,
    }));

  const selectMenu = (menu: ActiveMenu) => {
    setActiveMenu(menu);
    setCarSubView('list');
    setRoomSubView('list');
    setMobileMenuOpen(false);
  };

  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-[#eaf4fd] flex items-center justify-center text-xs font-semibold text-slate-500">
        Memeriksa akses Superadmin...
      </div>
    );
  }

  const sidebarNav = (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-5">
        <div className="p-3.5 bg-[#f0f7fe] rounded-2xl border border-blue-100 flex items-center justify-between">
          <div>
            <h1 className="text-xs font-extrabold tracking-wider uppercase text-slate-900">
              SUPER<span className="text-blue-600">ADMIN</span>
            </h1>
            <p className="text-[10px] text-slate-500">PLORA Master Panel</p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="space-y-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => selectMenu('mobil')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
              activeMenu === 'mobil'
                ? 'bg-blue-600 text-white font-bold shadow-xs'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Car size={16} />
              <span>Manajemen Mobil</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                activeMenu === 'mobil' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {cars.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectMenu('ruangan')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
              activeMenu === 'ruangan'
                ? 'bg-blue-600 text-white font-bold shadow-xs'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <DoorOpen size={16} />
              <span>Ruangan Rapat</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                activeMenu === 'ruangan' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {rooms.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectMenu('users')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
              activeMenu === 'users'
                ? 'bg-blue-600 text-white font-bold shadow-xs'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Users size={16} />
              <span>Manajemen User</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                activeMenu === 'users' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {users.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectMenu('history')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all cursor-pointer ${
              activeMenu === 'history'
                ? 'bg-blue-600 text-white font-bold shadow-xs'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FileSpreadsheet size={16} />
              <span>Log Peminjaman</span>
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                activeMenu === 'history' ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {logs.length}
            </span>
          </button>
        </nav>
      </div>

      <div className="pt-5 border-t border-slate-100 space-y-2.5">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-300 hover:bg-red-50 text-slate-700 hover:text-red-600 text-xs font-bold cursor-pointer"
        >
          <LogOut size={15} />
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#eaf4fd] text-slate-900 font-sans flex flex-col lg:flex-row">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 border text-xs font-bold ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 size={17} className="text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle size={17} className="text-red-600 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Mobile Top Header */}
      <div className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="p-2 rounded-xl bg-slate-100 text-slate-700 cursor-pointer"
          aria-label="Buka menu"
        >
          <Menu size={20} />
        </button>
        <span className="text-sm font-extrabold tracking-wide text-slate-900">
          SUPER<span className="text-blue-600">ADMIN</span>
        </span>
        <button
          type="button"
          onClick={handleLogout}
          className="p-2 rounded-xl bg-red-50 text-red-600 cursor-pointer"
          aria-label="Keluar"
        >
          <LogOut size={18} />
        </button>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 bg-white h-full p-4 shadow-2xl">{sidebarNav}</div>
          <div
            className="flex-1 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-white border-r border-slate-200/80 p-4 shrink-0 min-h-screen sticky top-0 h-screen">
        {sidebarNav}
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 space-y-5 max-w-6xl w-full mx-auto">
        {/* Section Header */}
        <header className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Master Data</p>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {activeMenu === 'mobil' && 'Manajemen Mobil Dinas'}
              {activeMenu === 'ruangan' && 'Manajemen Ruangan Rapat'}
              {activeMenu === 'users' && 'Manajemen User & Hak Akses'}
              {activeMenu === 'history' && 'Log Peminjaman Mobil & Ruangan'}
            </h2>
          </div>

          {activeMenu === 'mobil' && carSubView === 'list' && (
            <button
              type="button"
              onClick={() => handleOpenCarForm()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={16} />
              <span>Tambah Mobil</span>
            </button>
          )}

          {activeMenu === 'ruangan' && roomSubView === 'list' && (
            <button
              type="button"
              onClick={() => handleOpenRoomForm()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={16} />
              <span>Tambah Ruangan</span>
            </button>
          )}

          {activeMenu === 'users' && (
            <button
              type="button"
              onClick={() => {
                setUserFormRole('Staff');
                setUserDivisionInput('');
                setUserNameInput('');
                setUserPasswordInput('');
                setUserConfirmPasswordInput('');
                setIsUserModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <Plus size={16} />
              <span>Tambah User</span>
            </button>
          )}
        </header>

        {/* ================= 1. MANAJEMEN MOBIL ================= */}
        {activeMenu === 'mobil' && carSubView === 'list' && (
          <div className="space-y-4">
            <div className="relative max-w-sm">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari mobil atau plat nomor..."
                value={carSearch}
                onChange={(e) => setCarSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCars.map((car, idx) => (
                <div
                  key={car.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center gap-4"
                >
                  <div className="relative w-full sm:w-28 h-28 sm:h-20 rounded-xl bg-slate-50 border border-slate-200/70 shrink-0 overflow-hidden">
                    <Image
                      src={car.image}
                      alt={car.name}
                      fill
                      sizes="(max-width: 640px) 100vw, 112px"
                      unoptimized={car.image.startsWith('data:') || car.image.endsWith('.svg')}
                      className="object-contain p-1.5"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1 w-full">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-blue-600">{car.plateNumber}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          car.status === 'Tersedia'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-red-50 text-red-600 border-red-200'
                        }`}
                      >
                        {car.status}
                      </span>
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 truncate">{car.name}</h3>
                    <p className="text-[11px] text-slate-500">
                      {car.type} • {car.transmission} • {car.fuel}
                    </p>
                    <div className="flex items-center justify-end gap-1.5 pt-2">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveCar(idx, -1)}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Geser ke atas"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredCars.length - 1}
                        onClick={() => handleMoveCar(idx, 1)}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Geser ke bawah"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenCarForm(car)}
                        className="p-1.5 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 cursor-pointer"
                        title="Edit"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCar(car.id, car.name)}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 cursor-pointer"
                        title="Hapus"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CAR FORM */}
        {activeMenu === 'mobil' && carSubView === 'form' && (
          <form
            onSubmit={handleSaveCar}
            className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/80 shadow-xs max-w-2xl space-y-4 text-xs"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setCarSubView('list')}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ArrowLeft size={16} />
              </button>
              <h3 className="text-base font-extrabold text-slate-900">
                {editingCarId ? 'Edit Data Mobil' : 'Tambah Mobil Baru'}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Nama Mobil</label>
                <input
                  type="text"
                  required
                  value={carFormData.name}
                  onChange={(e) => setCarFormData({ ...carFormData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Plat Nomor</label>
                <input
                  type="text"
                  required
                  value={carFormData.plateNumber}
                  onChange={(e) => setCarFormData({ ...carFormData, plateNumber: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="font-semibold text-slate-700 block">Foto Mobil (Auto Hapus Background)</label>
              <label className="border-2 border-dashed border-blue-200 rounded-2xl p-5 bg-blue-50/40 flex flex-col items-center justify-center gap-1.5 cursor-pointer text-center">
                <Upload size={20} className="text-blue-600" />
                <span className="font-bold text-slate-700">
                  {isProcessingImage ? 'Memproses gambar...' : 'Pilih Foto Mobil (PNG/JPG/WEBP)'}
                </span>
                <input type="file" accept="image/*" onChange={handleCarImageSelect} className="hidden" />
              </label>
              {carFormData.image && (
                <div className="relative w-32 h-20 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
                  <Image src={carFormData.image} alt="Preview" fill sizes="128px" unoptimized className="object-contain p-1" />
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Jenis</label>
                <select
                  value={carFormData.type}
                  onChange={(e) => setCarFormData({ ...carFormData, type: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="SUV">SUV</option>
                  <option value="MPV">MPV</option>
                  <option value="Sedan">Sedan</option>
                  <option value="Hatchback">Hatchback</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Transmisi</label>
                <select
                  value={carFormData.transmission}
                  onChange={(e) => setCarFormData({ ...carFormData, transmission: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="Automatic">Automatic</option>
                  <option value="Manual">Manual</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">BBM</label>
                <select
                  value={carFormData.fuel}
                  onChange={(e) => setCarFormData({ ...carFormData, fuel: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                >
                  <option value="Bensin">Bensin</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Listrik">Listrik</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700">Status</label>
              <select
                value={carFormData.status}
                onChange={(e) => setCarFormData({ ...carFormData, status: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                <option value="Tersedia">Tersedia</option>
                <option value="Tidak Tersedia">Tidak Tersedia</option>
                <option value="Perawatan">Perawatan</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCarSubView('list')}
                className="px-4 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer"
              >
                Simpan Mobil
              </button>
            </div>
          </form>
        )}

        {/* ================= 2. MANAJEMEN RUANGAN RAPAT ================= */}
        {activeMenu === 'ruangan' && roomSubView === 'list' && (
          <div className="space-y-4">
            <div className="relative max-w-sm">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari ruangan atau lokasi..."
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredRooms.map((room, idx) => (
                <div
                  key={room.id}
                  className="bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-2xs flex flex-col"
                >
                  <div className="relative w-full aspect-[16/9] bg-slate-100">
                    <Image
                      src={room.image || '/image/ruang-rapat-1.svg'}
                      alt={room.name}
                      fill
                      sizes="(max-width: 768px) 100vw, 50vw"
                      unoptimized
                      className="object-cover"
                    />
                    <span
                      className={`absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                        room.status === 'Tersedia'
                          ? 'bg-emerald-50/95 text-emerald-700 border-emerald-200'
                          : 'bg-red-50/95 text-red-600 border-red-200'
                      }`}
                    >
                      {room.status}
                    </span>
                  </div>
                  <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      {room.location && room.location !== '-' && (
                        <p className="text-[11px] font-semibold text-blue-600">{room.location}</p>
                      )}
                      <h3 className="text-base font-extrabold text-slate-900">{room.name}</h3>
                      <p className="text-xs text-slate-600">{room.facilities}</p>
                    </div>
                    <div className="flex items-center justify-end gap-1.5 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveRoom(idx, -1)}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Geser ke atas"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredRooms.length - 1}
                        onClick={() => handleMoveRoom(idx, 1)}
                        className="p-1.5 rounded-lg bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                        title="Geser ke bawah"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <a
                        href={`/display/${getRoomDisplaySlug(room.name, idx + 1)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 text-[#00529c] border border-sky-200 text-xs font-bold cursor-pointer"
                        title="Buka URL Display Monitor Ruangan"
                      >
                        <Monitor size={13} />
                        <span>Display</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleOpenRoomForm(room)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold cursor-pointer"
                      >
                        <Edit2 size={13} />
                        <span>Edit / Foto</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoom(room.id, room.name)}
                        className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200 cursor-pointer"
                        title="Hapus"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ROOM FORM */}
        {activeMenu === 'ruangan' && roomSubView === 'form' && (
          <form
            onSubmit={handleSaveRoom}
            className="bg-white rounded-3xl p-5 sm:p-7 border border-slate-200/80 shadow-xs max-w-2xl space-y-4 text-xs"
          >
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setRoomSubView('list')}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 cursor-pointer"
              >
                <ArrowLeft size={16} />
              </button>
              <h3 className="text-base font-extrabold text-slate-900">
                {editingRoomId ? 'Edit Ruangan Rapat' : 'Tambah Ruangan Rapat Baru'}
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">Nama Ruangan</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Ruang Rapat Barito"
                  value={roomFormData.name}
                  onChange={(e) => setRoomFormData({ ...roomFormData, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="space-y-1.5">
                <label className="font-semibold text-slate-700">
                  Keterangan / Lokasi <span className="text-slate-400 font-normal">(Opsional)</span>
                </label>
                <input
                  type="text"
                  placeholder="Kosongkan jika tidak perlu"
                  value={roomFormData.location}
                  onChange={(e) => setRoomFormData({ ...roomFormData, location: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700">Status</label>
              <select
                value={roomFormData.status}
                onChange={(e) => setRoomFormData({ ...roomFormData, status: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                <option value="Tersedia">Tersedia</option>
                <option value="Tidak Tersedia">Tidak Tersedia</option>
                <option value="Perawatan">Perawatan</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700">Fasilitas (pisahkan dengan koma)</label>
              <input
                type="text"
                placeholder="Smart TV, Proyektor, AC, WiFi, Whiteboard"
                value={roomFormData.facilities}
                onChange={(e) => setRoomFormData({ ...roomFormData, facilities: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
              />
            </div>

            <div className="space-y-2">
              <label className="font-semibold text-slate-700 block">Foto Ruangan Rapat</label>
              <label className="border-2 border-dashed border-blue-200 rounded-2xl p-5 bg-blue-50/40 flex flex-col items-center justify-center gap-1.5 cursor-pointer text-center">
                <Upload size={20} className="text-blue-600" />
                <span className="font-bold text-slate-700">
                  {isProcessingImage ? 'Mengompres foto...' : 'Upload Foto Ruangan (JPG / PNG / WEBP)'}
                </span>
                <input type="file" accept="image/*" onChange={handleRoomImageSelect} className="hidden" />
              </label>
              {roomFormData.image && (
                <div className="relative w-48 h-28 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden">
                  <Image src={roomFormData.image} alt="Preview Ruangan" fill sizes="192px" unoptimized className="object-cover" />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRoomSubView('list')}
                className="px-4 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold cursor-pointer"
              >
                Simpan Ruangan
              </button>
            </div>
          </form>
        )}

        {/* ================= 3. MANAJEMEN USER ================= */}
        {activeMenu === 'users' && (
          <div className="space-y-4">
            <div className="relative max-w-sm">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama, username, atau divisi..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 font-bold flex items-center justify-center shrink-0">
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{u.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        @{u.username} • {u.division || '-'}
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 uppercase">
                        {u.role}
                      </span>
                    </div>
                  </div>
                  {u.role !== 'Superadmin' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u.id, u.name)}
                      className="p-2 rounded-xl bg-red-50 text-red-600 border border-red-200 shrink-0 cursor-pointer"
                      title="Hapus User"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= 4. LOG PEMINJAMAN ================= */}
        {activeMenu === 'history' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="bg-slate-100 p-1 rounded-xl inline-grid grid-cols-3 gap-1">
                {(['Semua', 'Mobil Dinas', 'Ruangan Rapat'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLogCategoryFilter(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      logCategoryFilter === cat ? 'bg-blue-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportToExcel(
                      toExportItems(filteredLogs),
                      'Audit_Peminjaman_Superadmin',
                      logPeriodInfo.fileSuffix
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold cursor-pointer"
                >
                  <FileSpreadsheet size={14} />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportToPDF(
                      toExportItems(filteredLogs),
                      'Audit_Peminjaman_Superadmin',
                      'Laporan Audit Peminjaman Mobil & Ruang Rapat',
                      logPeriodInfo.label,
                      logPeriodInfo.fileSuffix
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-bold cursor-pointer"
                >
                  <FileText size={14} />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={refreshLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            <PeriodFilterBar
              mode={logPeriodMode}
              monthValue={logPeriodMonth}
              rangeStart={logPeriodStart}
              rangeEnd={logPeriodEnd}
              totalCount={filteredLogs.length}
              onModeChange={setLogPeriodMode}
              onMonthChange={setLogPeriodMonth}
              onRangeStartChange={setLogPeriodStart}
              onRangeEndChange={setLogPeriodEnd}
              onReset={() => {
                setLogPeriodMode('all');
                setLogPeriodStart('');
                setLogPeriodEnd('');
              }}
            />

            {filteredLogs.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Belum ada log peminjaman.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredLogs.map((log) => (
                  <div
                    key={`${log.category}-${log.id}`}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-blue-700">{log.id}</span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                          {log.category}
                        </span>
                        <span className="text-[11px] text-slate-400">{log.requestDate}</span>
                      </div>
                      <p className="text-slate-800">
                        <strong>{log.borrowerName}</strong> ({log.division}) —{' '}
                        <strong>{log.facilityName}</strong> ({log.destinationOrAgenda})
                      </p>
                    </div>
                    <span className="font-bold text-[11px] uppercase px-2.5 py-1 rounded-full bg-white border border-slate-200 self-start sm:self-center">
                      {log.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modal Tambah User */}
      {isUserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">Tambah User Baru</h3>
              <button
                type="button"
                onClick={() => setIsUserModalOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Role</label>
                <select
                  value={userFormRole}
                  onChange={(e) => setUserFormRole(e.target.value as 'Staff' | 'Admin' | 'Superadmin')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white font-bold"
                >
                  <option value="Staff">Staff</option>
                  <option value="Admin">Admin</option>
                  <option value="Superadmin">Superadmin</option>
                </select>
              </div>
              {userFormRole === 'Staff' ? (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Divisi (sekaligus Username)</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Operasi Pelabuhan"
                    value={userDivisionInput}
                    onChange={(e) => setUserDivisionInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700">Nama Lengkap</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Ahmad Fauzi"
                    value={userNameInput}
                    onChange={(e) => setUserNameInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Password</label>
                <input
                  type="password"
                  required
                  value={userPasswordInput}
                  onChange={(e) => setUserPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Konfirmasi Password</label>
                <input
                  type="password"
                  required
                  value={userConfirmPasswordInput}
                  onChange={(e) => setUserConfirmPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsUserModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  Simpan User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
