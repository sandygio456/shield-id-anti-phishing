'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ShieldAlert,
  MessageSquareWarning,
  BookOpen,
  Flag,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LogIn,
  LogOut,
} from 'lucide-react';
import { StaffSession } from '@/types/phishing';
import { clearStaffSession, getStaffSession } from '@/lib/storageStore';

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<StaffSession | null>(null);

  useEffect(() => {
    const syncAuth = () => setSession(getStaffSession());
    syncAuth();
    window.addEventListener('shield-auth-change', syncAuth);
    return () => window.removeEventListener('shield-auth-change', syncAuth);
  }, [pathname]);

  const handleLogout = () => {
    clearStaffSession();
    setSession(null);
    if (pathname === '/dashboard') {
      router.push('/login');
    }
  };

  const publicNavItems = [
    { href: '/', label: 'Pemindai', icon: ShieldAlert },
    { href: '/simulasi', label: 'Simulasi', icon: MessageSquareWarning },
    { href: '/edukasi', label: 'Edukasi', icon: BookOpen },
    { href: '/lapor', label: 'Lapor', icon: Flag },
    { href: '/sus', label: 'Kuesioner SUS', icon: ClipboardCheck },
    { href: '/panduan', label: 'Panduan HKI', icon: FileText },
  ];

  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#171717] bg-[#F4F2ED]/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#171717] bg-[#C7F464] font-extrabold text-[#171717]">
            S
          </span>
          <div>
            <span className="block text-base font-extrabold tracking-tight text-[#171717]">
              SHIELD.ID
            </span>
            <span className="block text-[11px] font-medium text-[#858585]">
              Deteksi Phishing & Literasi Siber
            </span>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5">
          {publicNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-bold transition-all ${
                  isActive
                    ? 'border-[#171717] bg-[#171717] text-[#F4F2ED]'
                    : 'border-[#171717]/15 bg-white text-[#171717] hover:border-[#171717]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {session ? (
            <>
              <Link
                href="/dashboard"
                className={`flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-bold transition-all ${
                  pathname === '/dashboard'
                    ? 'border-[#171717] bg-[#C7F464] text-[#171717]'
                    : 'border-[#171717] bg-[#C7F464]/70 text-[#171717] hover:bg-[#C7F464]'
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>
                  Dashboard ({session.user.role === 'admin' ? 'Admin' : 'Validator'})
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Keluar dari sesi staf"
                className="flex items-center gap-1 rounded-lg border-2 border-[#171717]/20 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:border-rose-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className={`flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1.5 text-xs font-bold transition-all ${
                pathname === '/login'
                  ? 'border-[#171717] bg-[#171717] text-[#F4F2ED]'
                  : 'border-[#171717] bg-white text-[#171717] hover:bg-[#C7F464]'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Login Staf</span>
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
