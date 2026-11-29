'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ClipboardCheck, Award, ArrowRight, CheckCircle2 } from 'lucide-react';
import {
  SUS_QUESTIONS,
  calculateSusScore,
  getActiveRespondent,
  saveSusSubmission,
} from '@/lib/storageStore';
import RespondentStepper from '@/components/RespondentStepper';

export default function SusQuestionnairePage() {
  const [respondentCode, setRespondentCode] = useState('RSP-004');
  const [respondentName, setRespondentName] = useState('');
  const [partnerGroup, setPartnerGroup] = useState('SMAN 1 Jakarta - XI IPA 2');
  const [answers, setAnswers] = useState<number[]>(Array(10).fill(0));
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<{ score: number; gradeLabel: string } | null>(null);

  useEffect(() => {
    const saved = getActiveRespondent();
    if (saved) {
      setRespondentCode(saved.respondentCode);
      setRespondentName(saved.respondentName);
      setPartnerGroup(saved.partnerGroup);
    }
  }, []);

  const handleSelect = (qIndex: number, value: number) => {
    const updated = [...answers];
    updated[qIndex] = value;
    setAnswers(updated);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (answers.some((val) => val === 0)) {
      setErrorMsg('Harap isi seluruh 10 pernyataan kuesioner sebelum menghitung skor SUS.');
      return;
    }

    const computed = calculateSusScore(answers);
    try {
      await saveSusSubmission({
        id: `sus-${Date.now()}`,
        respondentCode: respondentCode.trim().toUpperCase() || 'RSP-004',
        respondentName: respondentName.trim() || 'Responden Uji Coba',
        partnerGroup,
        answers,
        susScore: computed.score,
        gradeLabel: computed.gradeLabel,
        submittedAt: new Date().toLocaleString('id-ID'),
      });
      window.dispatchEvent(new Event('shield-respondent-change'));
      setResult(computed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan jawaban kuesioner SUS.'
      );
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <RespondentStepper currentStep={4} />

      <section className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#171717] bg-[#C7F464] px-3 py-1 text-xs font-bold uppercase tracking-wider">
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>System Usability Scale (Brooke, 1996)</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Kuesioner Evaluasi Kebergunaan Aplikasi (SUS)
        </h1>
        <p className="text-sm text-[#525252]">
          Berikan penilaian Anda terhadap kemudahan penggunaan antarmuka SHIELD.ID pada skala{' '}
          <span className="font-bold">1 (Sangat Tidak Setuju)</span> hingga{' '}
          <span className="font-bold">5 (Sangat Setuju)</span>.
        </p>
      </section>

      {result ? (
        <div className="space-y-6 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#C7F464]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#858585]">
                Kode: {respondentCode} • Seluruh 4 Tahap Evaluasi Selesai
              </span>
              <h2 className="text-xl font-extrabold">Terima Kasih atas Partisipasi Anda!</h2>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-5 text-center">
              <span className="block text-xs font-bold uppercase text-[#858585]">
                Skor SUS Responden
              </span>
              <span className="mt-1 block text-4xl font-extrabold">{result.score}</span>
              <span className="mt-1 block text-xs text-[#525252]">dari skala maksimal 100</span>
            </div>

            <div className="flex flex-col justify-center rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-5">
              <span className="text-xs font-bold uppercase text-[#858585]">
                Interpretasi Kelayakan
              </span>
              <p className="mt-1 text-base font-extrabold">{result.gradeLabel}</p>
              <p className="mt-1 text-xs text-[#525252]">
                Batas standar kelayakan sistem informasi (Acceptable) berada pada skor ≥ 68.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-5 py-2.5 text-sm font-bold text-[#F4F2ED]"
            >
              <span>Kembali ke Halaman Utama</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]"
        >
          <div className="grid gap-4 border-b border-[#171717]/15 pb-5 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold">Kode Responden *</label>
              <input
                type="text"
                value={respondentCode}
                onChange={(e) => {
                  setRespondentCode(e.target.value.toUpperCase());
                  setErrorMsg('');
                }}
                placeholder="RSP-004"
                className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3.5 py-2 font-mono text-sm font-bold uppercase focus:border-[#171717] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold">Nama Responden</label>
              <input
                type="text"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                placeholder="Contoh: Ahmad Fauzan"
                className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3.5 py-2 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold">Kelompok Mitra</label>
              <select
                value={partnerGroup}
                onChange={(e) => setPartnerGroup(e.target.value)}
                className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3.5 py-2 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
              >
                <option value="SMAN 1 Jakarta - XI IPA 2">SMAN 1 Jakarta - XI IPA 2</option>
                <option value="SMK Telkom - XII TKJ 1">SMK Telkom - XII TKJ 1</option>
                <option value="Karang Taruna RW 05">Karang Taruna RW 05</option>
                <option value="Responden Umum">Responden Umum</option>
              </select>
            </div>
          </div>

          <div className="space-y-4">
            {SUS_QUESTIONS.map((q, idx) => (
              <div
                key={q.id}
                className="space-y-3 rounded-xl border border-[#171717]/15 bg-[#F4F2ED]/60 p-4"
              >
                <p className="text-sm font-bold">
                  {q.id}. {q.text}
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {[1, 2, 3, 4, 5].map((val) => {
                    const active = answers[idx] === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => handleSelect(idx, val)}
                        className={`flex flex-col items-center rounded-lg border-2 py-2 text-xs font-extrabold transition ${
                          active
                            ? 'border-[#171717] bg-[#C7F464] text-[#171717]'
                            : 'border-[#171717]/15 bg-white text-[#525252] hover:border-[#171717]'
                        }`}
                      >
                        <span className="text-sm">{val}</span>
                        <span className="mt-0.5 text-[10px] font-medium">
                          {val === 1
                            ? 'Sangat Tdk Setuju'
                            : val === 3
                            ? 'Netral'
                            : val === 5
                            ? 'Sangat Setuju'
                            : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-600 bg-rose-50 p-3 text-xs font-bold text-rose-900">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-5 py-3.5 text-sm font-bold text-[#F4F2ED] transition hover:bg-[#171717]/90"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Hitung & Simpan Skor SUS</span>
          </button>
        </form>
      )}
    </div>
  );
}
