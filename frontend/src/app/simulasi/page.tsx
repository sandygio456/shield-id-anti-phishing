'use client';

import { useState, useRef, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  XCircle,
  ArrowRight,
  RotateCcw,
  Award,
  Clock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  BookOpen,
} from 'lucide-react';
import { AnswerRecord, TestPhase } from '@/types/phishing';
import { PRE_TEST_SCENARIOS, POST_TEST_SCENARIOS } from '@/lib/fallbackEngine';
import {
  fetchAssessments,
  getActiveRespondent,
  saveAssessment,
  setActiveRespondent,
} from '@/lib/storageStore';
import RespondentStepper from '@/components/RespondentStepper';

function SimulationInner() {
  const searchParams = useSearchParams();
  const [respondentCode, setRespondentCode] = useState('RSP-004');
  const [respondentName, setRespondentName] = useState('');
  const [partnerGroup, setPartnerGroup] = useState('SMAN 1 Jakarta - XI IPA 2');
  const [hasStarted, setHasStarted] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState('');

  const [phase, setPhase] = useState<TestPhase>('pre_test');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedGuess, setSelectedGuess] = useState<boolean | null>(null);
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [isCompleted, setIsCompleted] = useState(false);

  const questionStartTime = useRef<number>(Date.now());

  useEffect(() => {
    const queryPhase = searchParams.get('phase');
    if (queryPhase === 'post_test' || queryPhase === 'pre_test') {
      setPhase(queryPhase);
      setHasStarted(false);
      setIsCompleted(false);
      setDuplicateWarning('');
    }

    const savedProfile = getActiveRespondent();
    if (savedProfile) {
      setRespondentCode(savedProfile.respondentCode);
      setRespondentName(savedProfile.respondentName);
      setPartnerGroup(savedProfile.partnerGroup);
    }
  }, [searchParams]);

  const activeScenarios = phase === 'pre_test' ? PRE_TEST_SCENARIOS : POST_TEST_SCENARIOS;
  const currentScenario = activeScenarios[currentIndex];
  const totalQuestions = activeScenarios.length;

  const generateCode = () => {
    const num = Math.floor(100 + Math.random() * 900);
    setRespondentCode(`RSP-${num}`);
    setDuplicateWarning('');
  };

  const startSession = async () => {
    setDuplicateWarning('');
    const cleanCode = respondentCode.trim().toUpperCase() || 'RSP-004';
    const cleanName = respondentName.trim() || 'Responden Uji Coba';

    const existingList = await fetchAssessments();
    const alreadyDone = existingList.some(
      (a) => a.respondentCode.trim().toUpperCase() === cleanCode && a.phase === phase
    );
    if (alreadyDone) {
      setDuplicateWarning(
        `Kode ${cleanCode} sudah tercatat menyelesaikan ${
          phase === 'pre_test' ? 'Pre-Test (Set A)' : 'Post-Test (Set B)'
        }. Gunakan kode baru atau lanjut ke tahap berikutnya pada tracker di atas.`
      );
      return;
    }

    setRespondentCode(cleanCode);
    setRespondentName(cleanName);
    setActiveRespondent({
      respondentCode: cleanCode,
      respondentName: cleanName,
      partnerGroup,
    });

    setHasStarted(true);
    setCurrentIndex(0);
    setSelectedGuess(null);
    setRecords([]);
    setIsCompleted(false);
    questionStartTime.current = Date.now();
  };

  const handleAnswer = (guessedPhishing: boolean) => {
    if (selectedGuess !== null) return;

    const elapsedMs = Date.now() - questionStartTime.current;
    const isCorrect = guessedPhishing === currentScenario.is_phishing;

    const updatedRecords = [
      ...records,
      {
        scenario_id: currentScenario.id,
        user_guessed_phishing: guessedPhishing,
        is_correct: isCorrect,
        response_time_ms: elapsedMs,
      },
    ];

    setSelectedGuess(guessedPhishing);
    setRecords(updatedRecords);
  };

  const handleNext = async () => {
    if (currentIndex + 1 < totalQuestions) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedGuess(null);
      questionStartTime.current = Date.now();
    } else {
      const correctCount = records.filter((r) => r.is_correct).length;
      const finalScore = Math.round((correctCount / totalQuestions) * 100);
      const avgSec = Number(
        (records.reduce((acc, r) => acc + r.response_time_ms, 0) / records.length / 1000).toFixed(1)
      );

      try {
        await saveAssessment({
          id: `asm-${Date.now()}`,
          respondentCode: respondentCode.trim().toUpperCase() || 'RSP-004',
          respondentName: respondentName.trim() || 'Responden Uji Coba',
          partnerGroup,
          phase,
          scorePercentage: finalScore,
          correctCount,
          totalQuestions,
          avgResponseSec: avgSec,
          completedAt: new Date().toLocaleString('id-ID'),
        });
        window.dispatchEvent(new Event('shield-respondent-change'));
        setIsCompleted(true);
      } catch (err) {
        setDuplicateWarning(
          err instanceof Error ? err.message : 'Gagal menyimpan hasil simulasi.'
        );
        setHasStarted(false);
      }
    }
  };

  const resetSession = (nextPhase?: TestPhase) => {
    if (nextPhase) setPhase(nextPhase);
    setCurrentIndex(0);
    setSelectedGuess(null);
    setRecords([]);
    setIsCompleted(false);
    questionStartTime.current = Date.now();
  };

  const correctCount = records.filter((r) => r.is_correct).length;
  const finalScore = Math.round((correctCount / totalQuestions) * 100);
  const avgResponseSec =
    records.length > 0
      ? (records.reduce((acc, r) => acc + r.response_time_ms, 0) / records.length / 1000).toFixed(1)
      : '0.0';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <RespondentStepper currentStep={phase === 'pre_test' ? 1 : 3} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Simulasi Kotak Masuk</h1>
          <p className="text-sm text-[#525252]">
            Instrumen evaluasi literasi <span className="font-semibold">Pre-Test (Set A)</span> dan{' '}
            <span className="font-semibold">Post-Test (Set B)</span> dengan kode peserta berpasangan.
          </p>
        </div>

        <div className="inline-flex rounded-xl border-2 border-[#171717] bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setPhase('pre_test');
              setHasStarted(false);
              setIsCompleted(false);
              setDuplicateWarning('');
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              phase === 'pre_test' ? 'bg-[#C7F464] text-[#171717]' : 'text-[#858585]'
            }`}
          >
            Sesi Pre-Test (Set A)
          </button>
          <button
            type="button"
            onClick={() => {
              setPhase('post_test');
              setHasStarted(false);
              setIsCompleted(false);
              setDuplicateWarning('');
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              phase === 'post_test' ? 'bg-[#C7F464] text-[#171717]' : 'text-[#858585]'
            }`}
          >
            Sesi Post-Test (Set B)
          </button>
        </div>
      </div>

      {!hasStarted ? (
        <div className="space-y-5 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#C7F464]">
              <UserCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold">Identitas & Kode Berpasangan Responden</h2>
              <p className="text-xs text-[#525252]">
                Gunakan <span className="font-bold">Kode Responden yang sama</span> saat Pre-Test,
                Post-Test, dan SUS agar sistem menghitung <span className="italic">N-Gain Score</span>{' '}
                secara otomatis.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold">Kode Responden *</label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={respondentCode}
                  onChange={(e) => {
                    setRespondentCode(e.target.value.toUpperCase());
                    setDuplicateWarning('');
                  }}
                  placeholder="RSP-004"
                  className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3 py-2.5 font-mono text-sm font-bold uppercase focus:border-[#171717] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={generateCode}
                  title="Buat kode acak baru"
                  className="rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED] px-2.5 text-xs font-bold hover:border-[#171717]"
                >
                  Acak
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold">Nama Lengkap Responden</label>
              <input
                type="text"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                placeholder="Contoh: Ahmad Fauzan"
                className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3.5 py-2.5 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold">Kelompok Mitra / Instansi</label>
              <select
                value={partnerGroup}
                onChange={(e) => setPartnerGroup(e.target.value)}
                className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 px-3.5 py-2.5 text-sm focus:border-[#171717] focus:bg-white focus:outline-none"
              >
                <option value="SMAN 1 Jakarta - XI IPA 2">SMAN 1 Jakarta - XI IPA 2</option>
                <option value="SMK Telkom - XII TKJ 1">SMK Telkom - XII TKJ 1</option>
                <option value="Karang Taruna RW 05">Karang Taruna RW 05</option>
                <option value="Responden Umum">Responden Umum</option>
              </select>
            </div>
          </div>

          {duplicateWarning && (
            <div className="rounded-xl border border-amber-700 bg-amber-50 p-3 text-xs font-bold text-amber-950">
              {duplicateWarning}
            </div>
          )}

          <button
            type="button"
            onClick={startSession}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-5 py-3 text-sm font-bold text-[#F4F2ED] transition hover:bg-[#171717]/90"
          >
            <span>
              Mulai Sesi{' '}
              {phase === 'pre_test'
                ? 'Pre-Test (Set Soal A — 5 Skenario)'
                : 'Post-Test (Set Soal B — 5 Skenario Baru)'}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : isCompleted ? (
        <div className="space-y-6 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#C7F464]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#858585]">
                Kode: {respondentCode} •{' '}
                {phase === 'pre_test' ? 'Pre-Test (Set A)' : 'Post-Test (Set B)'}
              </span>
              <h2 className="text-xl font-extrabold">
                Hasil Evaluasi: {respondentName || 'Responden Uji Coba'}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-4 text-center">
              <span className="block text-xs font-semibold text-[#858585]">Skor Literasi</span>
              <span className="mt-1 block text-2xl font-extrabold">{finalScore}%</span>
            </div>
            <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-4 text-center">
              <span className="block text-xs font-semibold text-[#858585]">Jawaban Tepat</span>
              <span className="mt-1 block text-2xl font-extrabold">
                {correctCount} / {totalQuestions}
              </span>
            </div>
            <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED] p-4 text-center">
              <span className="block text-xs font-semibold text-[#858585]">Rata-rata Waktu</span>
              <span className="mt-1 block text-2xl font-extrabold">{avgResponseSec} dtk</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => resetSession()}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#171717] bg-white px-4 py-2.5 text-sm font-bold hover:bg-[#F4F2ED]"
            >
              <RotateCcw className="h-4 w-4" />
              Ulangi Latihan (Tanpa Simpan Ganda)
            </button>
            {phase === 'pre_test' ? (
              <Link
                href="/edukasi"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#171717] bg-[#C7F464] px-4 py-2.5 text-sm font-bold text-[#171717]"
              >
                <BookOpen className="h-4 w-4" />
                Lanjut ke Modul Edukasi Intervensi
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link
                href="/sus"
                className="inline-flex items-center gap-2 rounded-xl border-2 border-[#171717] bg-[#C7F464] px-4 py-2.5 text-sm font-bold text-[#171717]"
              >
                Isi Kuesioner Kebergunaan (SUS)
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>
              {phase === 'pre_test' ? 'Set A (Pre-Test)' : 'Set B (Post-Test)'} • Skenario{' '}
              {currentIndex + 1} dari {totalQuestions} ({respondentCode})
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-[#F4F2ED] px-2.5 py-1 uppercase">
              <Clock className="h-3.5 w-3.5" />
              Kanal: {currentScenario.channel}
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F4F2ED]">
            <div
              className="h-full bg-[#171717] transition-all duration-300"
              style={{ width: `${((currentIndex + 1) / totalQuestions) * 100}%` }}
            />
          </div>

          <div className="rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED] p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#171717]/10 pb-2.5">
              <div>
                <p className="text-sm font-extrabold">{currentScenario.sender_display}</p>
                <p className="font-mono text-xs text-[#525252]">
                  {currentScenario.sender_identifier}
                </p>
              </div>
              <span className="text-xs font-semibold text-[#858585]">
                {currentScenario.timestamp}
              </span>
            </div>

            <div className="rounded-xl border border-[#171717]/15 bg-white p-4 text-sm leading-relaxed shadow-sm">
              {currentScenario.message_body}
            </div>
          </div>

          {selectedGuess === null ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleAnswer(false)}
                className="flex items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-emerald-50 px-4 py-3.5 text-sm font-bold text-emerald-950 transition hover:bg-emerald-100"
              >
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                Pesan Ini Aman
              </button>
              <button
                type="button"
                onClick={() => handleAnswer(true)}
                className="flex items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-rose-50 px-4 py-3.5 text-sm font-bold text-rose-950 transition hover:bg-rose-100"
              >
                <ShieldAlert className="h-5 w-5 text-rose-700" />
                Indikasi Phishing / Penipuan
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {(() => {
                const isCorrect = selectedGuess === currentScenario.is_phishing;
                return (
                  <div
                    className={`flex items-start gap-3 rounded-xl border-2 p-4 ${
                      isCorrect
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                        : 'border-rose-600 bg-rose-50 text-rose-950'
                    }`}
                  >
                    {isCorrect ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    )}
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-extrabold">
                        {isCorrect ? 'Analisis Anda Tepat!' : 'Kurang Tepat — Perhatikan Indikatornya'}
                      </p>
                      <p className="font-semibold">
                        Status Sebenarnya:{' '}
                        {currentScenario.is_phishing
                          ? `PHISHING (${currentScenario.scam_category})`
                          : `AMAN (${currentScenario.scam_category})`}
                      </p>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2 rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/70 p-4">
                <span className="text-xs font-bold uppercase tracking-wider text-[#525252]">
                  Bedah Indikator Keamanan (Red Flags):
                </span>
                <ul className="space-y-1.5 text-xs leading-relaxed">
                  {currentScenario.red_flags.map((flag, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#171717]" />
                      <span>{flag}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-5 py-3 text-sm font-bold text-[#F4F2ED] transition hover:bg-[#171717]/90"
              >
                <span>
                  {currentIndex + 1 < totalQuestions
                    ? 'Lanjut ke Skenario Berikutnya'
                    : 'Lihat & Simpan Skor Akhir'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SimulationPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm font-bold text-[#525252]">
          Memuat instrumen simulasi...
        </div>
      }
    >
      <SimulationInner />
    </Suspense>
  );
}
