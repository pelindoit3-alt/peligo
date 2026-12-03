'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  Car,
  DoorOpen,
  CheckCircle2,
  HelpCircle,
  Loader2,
  X,
} from 'lucide-react';
import { saveSession } from '../lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const json = await res.json();

      if (!res.ok || json.error) {
        setErrorMessage(json.error || 'Login gagal. Periksa username dan password Anda.');
        setIsLoading(false);
        return;
      }

      saveSession(json.user);

      const role = json.user.role as string;
      if (role === 'Superadmin') {
        router.push('/superadmin');
      } else if (role === 'Admin') {
        router.push('/admin');
      } else {
        router.push('/dashboard');
      }
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server. Coba lagi.');
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-[#e6f2fc] via-[#f4f9ff] to-[#dcecfb] flex items-center justify-center p-4 sm:p-6 font-sans relative overflow-hidden">
      {/* Subtle decorative background accents */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-blue-300/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-sky-300/25 blur-3xl" />

      {/* Main Split Card */}
      <div className="relative z-10 w-full max-w-4xl bg-white rounded-3xl shadow-xl shadow-blue-950/10 border border-white/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* ================= LEFT BRAND SHOWCASE (Desktop) ================= */}
        <div className="hidden lg:flex lg:col-span-6 bg-gradient-to-br from-[#003b73] via-[#00529c] to-[#0284c7] text-white p-9 flex-col justify-between relative overflow-hidden">
          {/* Decorative circles */}
          <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-64 h-64 rounded-full bg-sky-300/10" />

          {/* Top Tag */}
          <div className="relative z-10 space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-[11px] font-bold tracking-wide">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              PLORA • PORTAL FASILITAS
            </span>

            <div className="space-y-2">
              <h1 className="text-2xl xl:text-3xl font-extrabold leading-tight tracking-tight">
                Peminjaman Mobil Dinas &amp; Ruang Rapat
              </h1>
              <p className="text-xs text-blue-100/90 leading-relaxed">
                Kelola pengajuan kendaraan operasional dan jadwal ruangan rapat Pelindo dalam satu sistem yang cepat dan terjadwal.
              </p>
            </div>
          </div>

          {/* Showcase Cards: Car + Meeting Room */}
          <div className="relative z-10 space-y-3 my-6">
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl p-3.5 flex items-center gap-3.5">
              <div className="relative w-24 h-14 rounded-xl bg-white/95 shrink-0 overflow-hidden p-1">
                <Image
                  src="/image/mobil pelindo hadap kanan.png"
                  alt="Mobil Dinas Pelindo"
                  fill
                  sizes="96px"
                  loading="eager"
                  className="object-contain p-1"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sky-200 text-[10px] font-bold uppercase tracking-wider">
                  <Car size={13} />
                  <span>Mobil Dinas</span>
                </div>
                <p className="text-xs font-bold text-white mt-0.5">Armada Operasional</p>
                <p className="text-[11px] text-blue-100/80 truncate">
                  Pantau ketersediaan &amp; ajukan real-time
                </p>
              </div>
            </div>

            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-2xl p-3.5 flex items-center gap-3.5">
              <div className="relative w-24 h-14 rounded-xl bg-white/95 shrink-0 overflow-hidden">
                <Image
                  src="/image/ruang-rapat-1.svg"
                  alt="Ruangan Rapat Pelindo"
                  fill
                  sizes="96px"
                  unoptimized
                  className="object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sky-200 text-[10px] font-bold uppercase tracking-wider">
                  <DoorOpen size={13} />
                  <span>Ruangan Rapat</span>
                </div>
                <p className="text-xs font-bold text-white mt-0.5">Booking Terjadwal</p>
                <p className="text-[11px] text-blue-100/80 truncate">
                  Cek slot kosong &amp; anti bentrok jam
                </p>
              </div>
            </div>
          </div>

          {/* Bottom Trust Indicators */}
          <div className="relative z-10 flex items-center gap-4 text-[11px] text-blue-100/90 font-medium pt-2 border-t border-white/15">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-300" />
              Cepat &amp; Simpel
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-emerald-300" />
              Persetujuan Real-Time
            </span>
          </div>
        </div>

        {/* ================= RIGHT LOGIN FORM (Mobile & Desktop) ================= */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
          <div className="w-full max-w-sm mx-auto space-y-6">
            {/* Logo & Mobile Feature Pills */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="relative h-7 w-32">
                  <Image
                    src="/image/logo.png"
                    alt="Logo Pelindo"
                    fill
                    sizes="128px"
                    loading="eager"
                    className="object-contain object-left"
                  />
                </div>
                <span className="text-[10px] font-extrabold tracking-wider uppercase text-blue-700 bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-full">
                  PLORA
                </span>
              </div>

              {/* Compact Mobile Highlight Pills */}
              <div className="flex lg:hidden items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-700 border border-sky-200/70 text-[11px] font-bold">
                  <Car size={13} />
                  Mobil Dinas
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200/70 text-[11px] font-bold">
                  <DoorOpen size={13} />
                  Ruang Rapat
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                  Selamat Datang
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Masuk dengan akun divisi atau admin Anda untuk melanjutkan.
                </p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              {errorMessage && (
                <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-xl px-3.5 py-3 text-xs text-red-700 font-semibold">
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Username */}
              <div className="space-y-1.5">
                <label htmlFor="login-username" className="text-xs font-bold text-slate-700 block">
                  Username / Divisi
                </label>
                <div className="relative flex items-center">
                  <User size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                  <input
                    id="login-username"
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="Contoh: staff, admin, atau nama divisi"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50/80 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all"
                  />
                </div>
              </div>

              {/* Password */}
              <div className="space-y-1.5">
                <label htmlFor="login-password" className="text-xs font-bold text-slate-700 block">
                  Password
                </label>
                <div className="relative flex items-center">
                  <Lock size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan password Anda"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-11 py-3 bg-slate-50/80 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                    className="absolute right-3 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 bg-[#00529c] hover:bg-[#003e77] disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs sm:text-sm rounded-xl shadow-md shadow-blue-900/15 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] mt-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    <span>Memverifikasi...</span>
                  </>
                ) : (
                  <>
                    <LogIn size={17} />
                    <span>Masuk</span>
                  </>
                )}
              </button>
            </form>

            {/* Footer Help */}
            <div className="pt-2 text-center border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowHelp(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#00529c] transition-colors cursor-pointer"
              >
                <HelpCircle size={14} />
                <span>Lupa password atau butuh bantuan?</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Help Info Modal */}
      {showHelp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl p-5 max-w-sm w-full shadow-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Bantuan Akun &amp; Login</h3>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Jika Anda lupa password atau belum memiliki akun divisi, silakan hubungi{' '}
              <strong className="text-slate-800">Admin Pool</strong> atau{' '}
              <strong className="text-slate-800">Tim IT Support Pelindo</strong> untuk pembuatan atau reset password akun Anda.
            </p>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="w-full py-2.5 rounded-xl bg-[#00529c] text-white text-xs font-bold cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
