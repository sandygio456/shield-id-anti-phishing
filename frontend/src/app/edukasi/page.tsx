'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ShieldAlert,
  Link2,
  Smartphone,
  CheckCircle2,
  ArrowRight,
  Lock,
} from 'lucide-react';
import RespondentStepper from '@/components/RespondentStepper';
import { getActiveRespondent, setActiveRespondent } from '@/lib/storageStore';

const DOMAIN_COMPARISONS = [
  {
    entity: 'Bank Rakyat Indonesia (BRI)',
    official: 'https://bri.co.id',
    fake: 'http://brii-layanan-nasabah.xyz',
    trick: 'Huruf ganda "brii", protokol HTTP tanpa gembok SSL, dan ekstensi .xyz berisiko tinggi.',
  },
  {
    entity: 'Bank Central Asia (BCA)',
    official: 'https://www.bca.co.id',
    fake: 'http://bcaa-verifikasi-akun.xyz/login',
    trick: 'Menambahkan huruf "a" ekstra pada domain serta memancing kepanikan pemblokiran akun.',
  },
  {
    entity: 'Bantuan Sosial Kemensos',
    official: 'https://cekbansos.kemensos.go.id',
    fake: 'https://tinyurl.com/cek-bansos-2026',
    trick: 'Situs resmi pemerintah selalu berakhiran .go.id dan tidak pernah memakai pemendek tautan.',
  },
];

const CHECKLIST_ITEMS = [
  'Saya memahami bahwa instansi resmi tidak pernah mengirim undangan, resi kurir, atau surat tilang dalam bentuk berkas .APK.',
  'Saya akan selalu memeriksa domain utama di sebelah kiri tanda garis miring pertama (/) dan memastikan akhiran resmi (.co.id / .go.id).',
  'Saya tidak akan pernah membagikan kode OTP 6 digit atau PIN kepada siapa pun, termasuk pihak yang mengaku petugas bank atau operator.',
];

export default function MicroEducationPage() {
  const [checked, setChecked] = useState<boolean[]>([false, false, false]);

  const toggleCheck = (idx: number) => {
    const next = checked.map((v, i) => (i === idx ? !v : v));
    setChecked(next);
    if (next.every(Boolean)) {
      const profile = getActiveRespondent();
      if (profile) {
        setActiveRespondent({ ...profile, educationCompleted: true });
      }
    }
  };

  const allChecked = checked.every(Boolean);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <RespondentStepper currentStep={2} />

      <section className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#171717] bg-[#C7F464] px-3 py-1 text-xs font-bold uppercase tracking-wider">
          <BookOpen className="h-3.5 w-3.5" />
          <span>Modul Intervensi Literasi Keamanan Siber</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Panduan Mengenali Rekayasa Sosial & Phishing
        </h1>
        <p className="text-sm text-[#525252]">
          Pelajari tiga pola serangan siber paling umum di Indonesia sebelum Anda melanjutkan ke{' '}
          <span className="font-bold text-[#171717]">Simulasi Post-Test (Set Soal B)</span>.
        </p>
      </section>

      <section className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#C7F464]">
            <Link2 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold">
              1. Anatomi URL Palsu & Teknik Typosquatting
            </h2>
            <p className="text-xs text-[#525252]">
              Pelaku memodifikasi ejaan domain resmi atau menyembunyikannya di balik pemendek URL.
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {DOMAIN_COMPARISONS.map((item) => (
            <div
              key={item.entity}
              className="space-y-2.5 rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/60 p-4 text-xs"
            >
              <p className="font-extrabold text-[#171717]">{item.entity}</p>
              <div className="rounded-lg border border-emerald-600/30 bg-emerald-50 p-2 font-mono text-[11px] text-emerald-950">
                <span className="block text-[10px] font-bold uppercase text-emerald-700">
                  Domain Resmi:
                </span>
                {item.official}
              </div>
              <div className="rounded-lg border border-rose-600/30 bg-rose-50 p-2 font-mono text-[11px] text-rose-950">
                <span className="block text-[10px] font-bold uppercase text-rose-700">
                  Jebakan Phishing:
                </span>
                {item.fake}
              </div>
              <p className="leading-relaxed text-[#525252]">{item.trick}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#171717] bg-rose-100">
              <Smartphone className="h-5 w-5 text-rose-700" />
            </div>
            <h2 className="text-base font-extrabold">2. Bahaya Berkas Instalasi (.APK)</h2>
          </div>
          <p className="text-xs leading-relaxed text-[#525252]">
            Berkas berekstensi <code className="font-mono font-bold text-[#171717]">.apk</code>{' '}
            adalah paket aplikasi Android, bukan foto resi kurir maupun kartu undangan digital.
          </p>
          <ul className="space-y-2 text-xs leading-relaxed">
            <li className="rounded-lg border border-[#171717]/15 bg-[#F4F2ED] p-2.5">
              <span className="font-bold">Izin READ_SMS:</span> Aplikasi jahat membaca seluruh SMS
              masuk secara diam-diam di latar belakang.
            </li>
            <li className="rounded-lg border border-[#171717]/15 bg-[#F4F2ED] p-2.5">
              <span className="font-bold">Pencurian Kode OTP:</span> Pelaku membajak transaksi
              mobile banking tanpa perlu menyentuh ponsel korban.
            </li>
          </ul>
        </section>

        <section className="space-y-3 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#C7F464]">
              <Lock className="h-5 w-5" />
            </div>
            <h2 className="text-base font-extrabold">3. Kerangka Pertahanan 3T</h2>
          </div>
          <div className="space-y-2 text-xs leading-relaxed">
            <div className="rounded-lg border border-[#171717]/15 bg-[#F4F2ED] p-2.5">
              <span className="font-extrabold">1. TAHAN:</span> Jangan panik saat menerima ancaman
              blokir rekening 2 jam atau iming-iming hadiah besar.
            </div>
            <div className="rounded-lg border border-[#171717]/15 bg-[#F4F2ED] p-2.5">
              <span className="font-extrabold">2. TELITI:</span> Periksa alamat pengirim,
              ekstensi file, serta pindai pesan melalui fitur Pemindai SHIELD.ID.
            </div>
            <div className="rounded-lg border border-[#171717]/15 bg-[#F4F2ED] p-2.5">
              <span className="font-extrabold">3. TANYA / VERIFIKASI:</span> Hubungi call center
              resmi bank/instansi secara mandiri sebelum mengambil tindakan.
            </div>
          </div>
        </section>
      </div>

      <section className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-[#171717]" />
          <h2 className="text-base font-extrabold">Konfirmasi Pemahaman Sebelum Post-Test</h2>
        </div>

        <div className="space-y-2.5">
          {CHECKLIST_ITEMS.map((text, idx) => (
            <label
              key={idx}
              onClick={() => toggleCheck(idx)}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 text-xs leading-relaxed transition ${
                checked[idx]
                  ? 'border-[#171717] bg-[#C7F464]/50 font-semibold'
                  : 'border-[#171717]/15 bg-[#F4F2ED]/50 hover:border-[#171717]'
              }`}
            >
              <input
                type="checkbox"
                checked={checked[idx]}
                onChange={() => {}}
                className="mt-0.5 h-4 w-4 accent-[#171717]"
              />
              <span>{text}</span>
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-[#525252]">
            {allChecked
              ? 'Semua poin pemahaman telah dikonfirmasi.'
              : 'Centang ketiga poin di atas untuk menandai kesiapan Anda.'}
          </span>
          <Link
            href="/simulasi?phase=post_test"
            onClick={() => {
              const profile = getActiveRespondent();
              if (profile) {
                setActiveRespondent({ ...profile, educationCompleted: true });
              }
            }}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-5 py-3 text-sm font-bold text-[#F4F2ED] transition hover:bg-[#171717]/90"
          >
            <CheckCircle2 className="h-4 w-4 text-[#C7F464]" />
            <span>Lanjut ke Simulasi Post-Test (Set Soal B)</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
