'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, Loader2, Headphones } from 'lucide-react';
import { saveSession } from '../lib/auth';

const REMEMBER_USER_KEY = 'plora_remember_username';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(REMEMBER_USER_KEY);
    if (saved) {
      const t = setTimeout(() => {
        setUsername(saved);
        setRememberMe(true);
      }, 0);
      return () => clearTimeout(t);
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setIsLoading(true);

    try {
      const cleanUser = username.trim();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password }),
      });

      const json = await res.json();

      if (!res.ok || json.error) {
        setErrorMessage(json.error || 'Login gagal. Periksa username dan password Anda.');
        setIsLoading(false);
        return;
      }

      if (rememberMe) {
        localStorage.setItem(REMEMBER_USER_KEY, cleanUser);
      } else {
        localStorage.removeItem(REMEMBER_USER_KEY);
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
    <div className="min-h-screen w-full flex items-center justify-center overflow-hidden relative font-sans text-[#1c2b4a] p-4">
      {/* Blurred Photo Background */}
      <div
        className="fixed -inset-3 bg-cover bg-center bg-no-repeat blur-[3px] scale-105"
        style={{ backgroundImage: "url('/image/background.png')" }}
        aria-hidden="true"
      />

      {/* Soft Blue Tint Overlay */}
      <div
        className="fixed inset-0"
        style={{
          background:
            'linear-gradient(135deg, rgba(214,232,255,0.35), rgba(120,170,235,0.3))',
        }}
        aria-hidden="true"
      />

      {/* Glassmorphism Login Card */}
      <main
        className="relative z-10 w-[min(430px,92vw)] px-7 sm:px-9 pt-9 pb-8 rounded-[42px] border-[1.5px] border-white/65"
        style={{
          background: 'rgba(255, 255, 255, 0.28)',
          backdropFilter: 'blur(28px) saturate(150%)',
          WebkitBackdropFilter: 'blur(28px) saturate(150%)',
          boxShadow:
            '0 20px 50px rgba(15, 59, 120, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.8)',
        }}
      >
        <div className="text-center text-[13px] font-bold tracking-[0.5px] text-[#1c2b4a]">
          PT PELABUHAN INDONESIA (PERSERO)
        </div>
        <div className="text-center text-[11px] text-[#4a5a78] mt-1">
          Sub Regional Kalimantan
        </div>

        <h1 className="mt-5 mb-1 text-center text-[40px] sm:text-[42px] font-extrabold tracking-[4px] text-[#12376e] leading-none">
          PLORA
        </h1>
        <div className="text-center text-[12.5px] font-medium text-[#35507f] mb-8">
          Pelindo Logistics &amp; Resource Access
        </div>

        <form onSubmit={handleLogin}>
          {errorMessage && (
            <div className="mb-5 flex items-start gap-2 rounded-2xl bg-red-50/90 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-500" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Username Field */}
          <div className="relative border-b border-[#9fb0cc] focus-within:border-b-2 focus-within:border-[#12376e] mb-[22px] transition-colors">
            <input
              type="text"
              required
              placeholder="Username"
              aria-label="Username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full border-0 bg-transparent py-2.5 pl-1 pr-8 text-[14px] text-[#12376e] placeholder-[#6b7a95] outline-none"
            />
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="#2b3b5c"
              className="pointer-events-none absolute right-0.5 top-[11px]"
              aria-hidden="true"
            >
              <circle cx="8" cy="4.5" r="3.5" />
              <path d="M1 15c0-4 3-6 7-6s7 2 7 6z" />
            </svg>
          </div>

          {/* Password Field */}
          <div className="relative border-b border-[#9fb0cc] focus-within:border-b-2 focus-within:border-[#12376e] mb-[22px] transition-colors">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Password"
              aria-label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border-0 bg-transparent py-2.5 pl-1 pr-8 text-[14px] text-[#12376e] placeholder-[#6b7a95] outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              className="absolute right-0 top-[9px] p-0.5 text-[#2b3b5c] hover:text-[#12376e] cursor-pointer"
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>

          {/* Remember Row */}
          <div className="flex items-center text-[12.5px] mb-6">
            <label className="flex items-center gap-2 text-[#35435f] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-3.5 h-3.5 rounded accent-[#12376e] cursor-pointer"
              />
              <span>Ingat saya</span>
            </label>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 rounded-[24px] text-white text-[15px] font-bold cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed transition-all active:scale-[0.99] flex items-center justify-center gap-2"
            style={{
              background: 'linear-gradient(90deg, #0f3b78, #1b56a5)',
              boxShadow: '0 8px 18px rgba(15, 59, 120, 0.3)',
            }}
          >
            {isLoading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                <span>Memverifikasi...</span>
              </>
            ) : (
              <span>Masuk</span>
            )}
          </button>
        </form>

        {/* IT Support Footer */}
        <div className="text-center text-[12.5px] text-[#4a5a78] mt-[22px] flex items-center justify-center gap-1.5 flex-wrap">
          <Headphones size={14} className="text-[#12376e] shrink-0" />
          <span>
            Ada kendala? Hubungi{' '}
            <a
              href="https://wa.me/6282357873736"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#12376e] font-bold hover:underline"
            >
              IT Support
            </a>
          </span>
        </div>
      </main>
    </div>
  );
}
