'use client';

import { useState, useEffect } from 'react';
import {
  Flag,
  Send,
  CheckCircle2,
  Clock,
  XCircle,
  ShieldAlert,
  DatabaseZap,
} from 'lucide-react';
import { PhishingReport } from '@/types/phishing';
import { addReport, fetchReports } from '@/lib/storageStore';

export default function ReportPhishingPage() {
  const [reporterName, setReporterName] = useState('');
  const [partnerGroup, setPartnerGroup] = useState('SMAN 1 Jakarta - XI IPA 2');
  const [suspectedCategory, setSuspectedCategory] = useState(
    'Malware Berkedok Kurir / Undangan (.APK)'
  );
  const [rawContent, setRawContent] = useState('');
  const [reports, setReports] = useState<PhishingReport[]>([]);
  const [filterTab, setFilterTab] = useState<'all' | 'verified' | 'pending'>('all');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const loadReports = async () => {
    const data = await fetchReports();
    setReports(data);
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawContent.trim()) return;

    const newReport: PhishingReport = {
      id: `rep-${Date.now()}`,
      reporterName: reporterName.trim() || 'Pengguna Anonim',
      partnerGroup,
      rawContent: rawContent.trim(),
      suspectedCategory,
      status: 'pending',
      validatorNotes: '',
      createdAt: new Date().toLocaleString('id-ID'),
    };

    await addReport(newReport);
    await loadReports();
    setRawContent('');
    setSubmittedNotice(true);
    setTimeout(() => setSubmittedNotice(false), 4000);
  };

  const verifiedThreats = reports.filter((r) => r.status === 'verified_phishing');

  const filteredReports = reports.filter((r) => {
    if (filterTab === 'verified') return r.status === 'verified_phishing';
    if (filterTab === 'pending') return r.status === 'pending';
    return true;
  });

  const renderStatusBadge = (status: PhishingReport['status']) => {
    if (status === 'verified_phishing') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Terverifikasi Phishing
        </span>
      );
    }
    if (status === 'rejected_safe') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
          <XCircle className="h-3.5 w-3.5" />
          Ditolak / Pesan Aman
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
        <Clock className="h-3.5 w-3.5" />
        Menunggu Moderasi Validator
      </span>
    );
  };

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#171717] bg-[#C7F464] px-3 py-1 text-xs font-bold uppercase tracking-wider">
          <Flag className="h-3.5 w-3.5" />
          <span>Crowdsourcing Threat Intelligence</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Laporkan Modus Penipuan & Papan Peringatan Publik
        </h1>
        <p className="max-w-2xl text-sm text-[#525252]">
          Kirimkan contoh pesan WhatsApp, SMS, atau tautan mencurigakan agar diverifikasi oleh
          Validator Keamanan dan dipublikasikan sebagai peringatan dini bagi masyarakat.
        </p>
      </section>

      {/* Verified Threat Feed Banner */}
      {verifiedThreats.length > 0 && (
        <section className="space-y-3 rounded-2xl border-2 border-[#171717] bg-[#171717] p-5 text-[#F4F2ED] shadow-[4px_4px_0px_#C7F464]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#C7F464]" />
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#C7F464]">
                Peringatan Dini: Modus Penipuan Terverifikasi Terbaru ({verifiedThreats.length})
              </h2>
            </div>
            <span className="text-[11px] text-[#A3A3A3]">
              Divalidasi langsung oleh Tim Keamanan Siber SHIELD.ID
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {verifiedThreats.slice(0, 4).map((threat) => (
              <div
                key={threat.id}
                className="space-y-2 rounded-xl border border-white/15 bg-white/5 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                    {threat.suspectedCategory}
                  </span>
                  {threat.promotedToCorpus && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C7F464]">
                      <DatabaseZap className="h-3 w-3" />
                      Terdaftar di Model AI
                    </span>
                  )}
                </div>
                <p className="line-clamp-2 font-mono text-[11px] text-[#E5E5E5]">
                  &ldquo;{threat.rawContent}&rdquo;
                </p>
                {threat.validatorNotes && (
                  <p className="text-[11px] text-[#C7F464]">
                    Analisis: {threat.validatorNotes}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-5 shadow-[4px_4px_0px_#171717] lg:col-span-5"
        >
          <h2 className="text-base font-extrabold">Formulir Laporan Pengguna</h2>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold">Nama Pelapor</label>
            <input
              type="text"
              value={reporterName}
              onChange={(e) => setReporterName(e.target.value)}
              placeholder="Contoh: Siti Rahmawati"
              className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3 py-2 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold">Kelompok Mitra</label>
            <select
              value={partnerGroup}
              onChange={(e) => setPartnerGroup(e.target.value)}
              className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3 py-2 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
            >
              <option value="SMAN 1 Jakarta - XI IPA 2">SMAN 1 Jakarta - XI IPA 2</option>
              <option value="SMK Telkom - XII TKJ 1">SMK Telkom - XII TKJ 1</option>
              <option value="Karang Taruna RW 05">Karang Taruna RW 05</option>
              <option value="Responden Umum">Responden Umum</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold">Dugaan Kategori Modus</label>
            <select
              value={suspectedCategory}
              onChange={(e) => setSuspectedCategory(e.target.value)}
              className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3 py-2 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
            >
              <option value="Malware Berkedok Kurir / Undangan (.APK)">
                Malware Berkedok Kurir / Undangan (.APK)
              </option>
              <option value="Phishing Perbankan / Perubahan Tarif">
                Phishing Perbankan / Perubahan Tarif
              </option>
              <option value="Phishing Bantuan Sosial / Pemerintah">
                Phishing Bantuan Sosial / Pemerintah
              </option>
              <option value="Undian Hadiah / Pencurian Kode OTP">
                Undian Hadiah / Pencurian Kode OTP
              </option>
              <option value="Lainnya / Mencurigakan">Lainnya / Mencurigakan</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold">Isi Pesan / Tautan Mencurigakan *</label>
            <textarea
              required
              rows={5}
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              placeholder="Tempelkan teks pesan dan tautan penipuan di sini..."
              className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 p-3 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-4 py-3 text-sm font-bold text-[#F4F2ED] transition hover:bg-[#171717]/90"
          >
            <Send className="h-4 w-4" />
            <span>Kirim ke Antrean Validator</span>
          </button>

          {submittedNotice && (
            <div className="rounded-xl border border-emerald-600 bg-emerald-50 p-3 text-xs font-bold text-emerald-900">
              Laporan berhasil disimpan ke server! Masuk sebagai Validator di menu Login Staf
              untuk memverifikasinya.
            </div>
          )}
        </form>

        <div className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-5 shadow-[4px_4px_0px_#171717] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold">
              Riwayat Laporan Masyarakat ({filteredReports.length})
            </h2>

            <div className="inline-flex rounded-lg border border-[#171717]/20 bg-[#F4F2ED] p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setFilterTab('all')}
                className={`rounded-md px-2.5 py-1 ${
                  filterTab === 'all' ? 'bg-[#171717] text-white' : 'text-[#525252]'
                }`}
              >
                Semua ({reports.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('verified')}
                className={`rounded-md px-2.5 py-1 ${
                  filterTab === 'verified' ? 'bg-[#171717] text-white' : 'text-[#525252]'
                }`}
              >
                Terverifikasi ({verifiedThreats.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterTab('pending')}
                className={`rounded-md px-2.5 py-1 ${
                  filterTab === 'pending' ? 'bg-[#171717] text-white' : 'text-[#525252]'
                }`}
              >
                Menunggu ({reports.filter((r) => r.status === 'pending').length})
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredReports.map((rep) => (
              <div
                key={rep.id}
                className="space-y-2 rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold">{rep.reporterName}</span>
                    <span className="mx-1.5 text-xs text-[#858585]">•</span>
                    <span className="text-xs text-[#525252]">{rep.partnerGroup}</span>
                  </div>
                  {renderStatusBadge(rep.status)}
                </div>

                <p className="rounded-lg border border-[#171717]/10 bg-white p-2.5 text-xs leading-relaxed">
                  {rep.rawContent}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#525252]">
                  <span className="font-semibold">Kategori: {rep.suspectedCategory}</span>
                  <span>{rep.createdAt}</span>
                </div>

                {rep.validatorNotes && (
                  <div className="rounded-lg bg-[#171717] px-3 py-2 text-xs text-[#F4F2ED]">
                    <span className="font-bold text-[#C7F464]">
                      Catatan {rep.validatedBy || 'Validator'}:{' '}
                    </span>
                    {rep.validatorNotes}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
