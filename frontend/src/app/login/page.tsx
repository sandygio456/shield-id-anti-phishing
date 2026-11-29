'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, LogIn, ShieldCheck, UserCog } from 'lucide-react';
import { loginStaffAccount } from '@/lib/storageStore';

export default function StaffLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginStaffAccount(email, password);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-6 py-4">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#C7F464]">
          <Lock className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Portal Autentikasi Staf</h1>
        <p className="text-xs text-[#525252]">
          Masuk menggunakan akun <span className="font-bold">Administrator</span> atau{' '}
          <span className="font-bold">Validator Keamanan</span> untuk mengelola data pengujian,
          evaluasi model NLP, dan moderasi ancaman.
        </p>
      </div>

      <form
        onSubmit={handleLogin}
        className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]"
      >
        <div className="space-y-1.5">
          <label className="block text-xs font-bold">Email Staf</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@shield.id"
            className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3.5 py-2.5 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-bold">Kata Sandi</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3.5 py-2.5 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-rose-600 bg-rose-50 p-3 text-xs font-bold text-rose-900">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-4 py-3 text-sm font-bold text-[#F4F2ED] transition hover:bg-[#171717]/90 disabled:opacity-50"
        >
          <LogIn className="h-4 w-4" />
          <span>{loading ? 'Memverifikasi Sesi...' : 'Masuk ke Workspace'}</span>
        </button>

        <div className="space-y-2 border-t border-[#171717]/15 pt-4">
          <span className="block text-[11px] font-bold uppercase tracking-wider text-[#858585]">
            Akun Pengujian Cepat (RBAC Demo):
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('admin@shield.id');
                setPassword('admin123');
                setError('');
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#171717]/30 bg-[#F4F2ED] px-3 py-2 text-xs font-bold hover:border-[#171717] hover:bg-[#C7F464]"
            >
              <UserCog className="h-3.5 w-3.5" />
              <span>Isi Akun Admin</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('validator@shield.id');
                setPassword('validator123');
                setError('');
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#171717]/30 bg-[#F4F2ED] px-3 py-2 text-xs font-bold hover:border-[#171717] hover:bg-[#C7F464]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Isi Akun Validator</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
