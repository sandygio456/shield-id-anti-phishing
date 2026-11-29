'use client';

import { FileText, Cpu, Layers, ShieldCheck, BookOpenCheck, Printer } from 'lucide-react';

export default function ManualGuidePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#171717] bg-[#C7F464] px-3 py-1 text-xs font-bold uppercase tracking-wider">
            <FileText className="h-3.5 w-3.5" />
            <span>Dokumentasi & Manual Penggunaan Program Komputer</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Panduan Operasional & Arsitektur SHIELD.ID v5
          </h1>
          <p className="text-xs text-[#525252]">
            Dokumen referensi teknis untuk uji lapangan responden serta lampiran pendaftaran Hak
            Kekayaan Intelektual (HKI).
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#171717] bg-white px-4 py-2.5 text-xs font-extrabold hover:bg-[#C7F464]"
        >
          <Printer className="h-4 w-4" />
          <span>Cetak / Simpan PDF Manual</span>
        </button>
      </div>

      {/* Ringkasan Ciptaan */}
      <section className="space-y-3 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
        <div className="flex items-center gap-2.5">
          <BookOpenCheck className="h-5 w-5" />
          <h2 className="text-base font-extrabold">1. Deskripsi & Kebaruan Program Komputer</h2>
        </div>
        <p className="text-xs leading-relaxed text-[#525252]">
          <strong className="text-[#171717]">SHIELD.ID</strong> adalah aplikasi web interaktif
          berbasis kecerdasan artifisial ringan untuk mendeteksi indikasi pesan{' '}
          <span className="italic">phishing</span> dan rekayasa sosial berbahasa Indonesia pada
          kanal WhatsApp, SMS, dan Email, yang dipadukan dengan instrumen evaluasi literasi
          keamanan siber (Pre-Test, Intervensi Edukasi Mikro, Post-Test, dan kuesioner kebergunaan
          SUS).
        </p>
      </section>

      {/* Arsitektur Hybrid */}
      <section className="space-y-3 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
        <div className="flex items-center gap-2.5">
          <Cpu className="h-5 w-5" />
          <h2 className="text-base font-extrabold">
            2. Arsitektur Deteksi Hybrid (Heuristik URL/Domain + NLP + OCR)
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-4">
            <p className="font-extrabold">Lapisan 1: Ekstraksi OCR</p>
            <p className="mt-1 leading-relaxed text-[#525252]">
              Membaca teks dari tangkapan layar (screenshot) menggunakan Tesseract OCR sehingga
              pengguna tidak perlu menyalin pesan secara manual.
            </p>
          </div>
          <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-4">
            <p className="font-extrabold">Lapisan 2: Heuristik & Levenshtein</p>
            <p className="mt-1 leading-relaxed text-[#525252]">
              Mendeteksi ekstensi berkas berbahaya (.apk/.exe), protokol HTTP tidak terenkripsi,
              pemendek URL, dan kemiripan domain (typosquatting) terhadap 14 instansi resmi.
            </p>
          </div>
          <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-4">
            <p className="font-extrabold">Lapisan 3: Klasifikasi NLP</p>
            <p className="mt-1 leading-relaxed text-[#525252]">
              Mengekstraksi fitur n-gram TF-IDF dan menghitung probabilitas rekayasa sosial
              menggunakan Logistic Regression yang dapat dilatih ulang secara bertahap.
            </p>
          </div>
        </div>
      </section>

      {/* Alur Penggunaan */}
      <section className="space-y-3 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
        <div className="flex items-center gap-2.5">
          <Layers className="h-5 w-5" />
          <h2 className="text-base font-extrabold">3. Alur Operasional Pengujian Responden</h2>
        </div>
        <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#525252]">
          <li>
            <strong className="text-[#171717]">Tahap 1 — Simulasi Pre-Test (Set A):</strong>{' '}
            Responden memasukkan Kode Responden (misal <code className="font-mono">RSP-004</code>)
            dan mengerjakan 5 skenario kotak masuk awal pada menu <span className="font-bold">Simulasi</span>.
          </li>
          <li>
            <strong className="text-[#171717]">Tahap 2 — Intervensi Edukasi & Pemindai:</strong>{' '}
            Responden mempelajari materi anatomi tautan dan bahaya file .apk pada menu{' '}
            <span className="font-bold">Edukasi</span> serta mencoba fitur{' '}
            <span className="font-bold">Pemindai</span>.
          </li>
          <li>
            <strong className="text-[#171717]">Tahap 3 — Simulasi Post-Test (Set B):</strong>{' '}
            Dengan Kode Responden yang sama, responden mengerjakan 5 skenario baru pada sesi
            Post-Test untuk mengukur peningkatan pemahaman (<span className="italic">N-Gain</span>).
          </li>
          <li>
            <strong className="text-[#171717]">Tahap 4 — Kuesioner SUS & Moderasi Staf:</strong>{' '}
            Responden mengisi 10 butir kuesioner <span className="font-bold">SUS</span>, sementara
            Administrator dan Validator memantau rekap dan melakukan{' '}
            <span className="italic">Active Learning</span> pada{' '}
            <span className="font-bold">Dashboard</span>.
          </li>
        </ol>
      </section>

      {/* Kontrol Akses RBAC */}
      <section className="space-y-2 rounded-2xl border-2 border-[#171717] bg-[#C7F464]/45 p-5">
        <div className="flex items-center gap-2 text-xs font-extrabold">
          <ShieldCheck className="h-4 w-4" />
          <span>Pengendalian Akses Berbasis Peran (Role-Based Access Control)</span>
        </div>
        <p className="text-xs leading-relaxed text-[#171717]">
          Sistem memisahkan hak akses antara <strong>Pengguna Publik / Responden</strong>,{' '}
          <strong>Validator Keamanan</strong> (moderasi laporan dan penambahan korpus NLP), serta{' '}
          <strong>Administrator Sistem</strong> (analitik N-Gain berpasangan, evaluasi Confusion
          Matrix, dan ekspor dataset penelitian).
        </p>
      </section>
    </div>
  );
}
