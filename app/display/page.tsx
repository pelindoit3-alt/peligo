'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Monitor, ExternalLink, Copy, Check, MapPin } from 'lucide-react';
import { getRoomDisplaySlug } from '../lib/roomSlug';

interface RoomRow {
  id: string;
  name: string;
  location?: string;
  capacity?: number;
  status?: string;
  display_order?: number;
}

export default function DisplayIndexPage() {
  const [rooms, setRooms] = useState<RoomRow[]>([]);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/rooms');
        const json = await res.json();
        if (active && Array.isArray(json.rooms)) {
          setRooms(json.rooms as RoomRow[]);
        }
      } catch (err) {
        console.error('Failed loading rooms:', err);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (slug: string) => {
    const fullUrl = `${window.location.origin}/display/${slug}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-[#eaf4fd] text-slate-900 font-sans py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="relative h-7 w-32 mb-2">
              <Image
                src="/image/logo.png"
                alt="Logo Pelindo"
                fill
                sizes="128px"
                loading="eager"
                className="object-contain object-left"
              />
            </div>
            <h1 className="text-xl font-extrabold text-slate-900">
              Display Monitor Ruangan Rapat
            </h1>
            <p className="text-xs text-slate-500">
              URL permanen tanpa login untuk dipasang di layar monitor masing-masing ruang rapat.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
            <Monitor size={14} />
            Auto-Refresh 5 Detik
          </span>
        </header>

        {isLoading ? (
          <div className="bg-white rounded-3xl p-10 text-center text-xs text-slate-400 border border-slate-200/80">
            Memuat daftar ruangan rapat...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {rooms.map((room, idx) => {
              const slug = getRoomDisplaySlug(room.name, idx + 1);
              const path = `/display/${slug}`;

              return (
                <div
                  key={room.id}
                  className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <span className="inline-block font-mono text-[11px] font-bold text-[#00529c] bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-lg">
                      {path}
                    </span>
                    <h2 className="text-base font-extrabold text-slate-900">{room.name}</h2>
                    {room.location && (
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={13} className="text-blue-500" />
                          {room.location}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <Link
                      href={path}
                      target="_blank"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#00529c] hover:bg-[#003e77] text-white text-xs font-bold transition-colors"
                    >
                      <ExternalLink size={14} />
                      <span>Buka Display</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleCopy(slug)}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition-colors"
                    >
                      {copiedSlug === slug ? (
                        <>
                          <Check size={14} className="text-emerald-600" />
                          <span className="text-emerald-700">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
