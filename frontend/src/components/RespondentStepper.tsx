'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle } from 'lucide-react';
import {
  fetchAssessments,
  fetchSusSubmissions,
  getActiveRespondent,
} from '@/lib/storageStore';

interface RespondentStepperProps {
  currentStep: 1 | 2 | 3 | 4;
}

export default function RespondentStepper({ currentStep }: RespondentStepperProps) {
  const [code, setCode] = useState<string>('');
  const [donePre, setDonePre] = useState(false);
  const [doneEdu, setDoneEdu] = useState(false);
  const [donePost, setDonePost] = useState(false);
  const [doneSus, setDoneSus] = useState(false);

  const syncProgress = async () => {
    const profile = getActiveRespondent();
    if (!profile?.respondentCode) {
      setCode('');
      return;
    }
    const upper = profile.respondentCode.trim().toUpperCase();
    setCode(upper);
    setDoneEdu(Boolean(profile.educationCompleted));

    const [asmList, susList] = await Promise.all([
      fetchAssessments(),
      fetchSusSubmissions(),
    ]);

    setDonePre(
      asmList.some(
        (a) => a.respondentCode.trim().toUpperCase() === upper && a.phase === 'pre_test'
      )
    );
    setDonePost(
      asmList.some(
        (a) => a.respondentCode.trim().toUpperCase() === upper && a.phase === 'post_test'
      )
    );
    setDoneSus(susList.some((s) => s.respondentCode.trim().toUpperCase() === upper));
  };

  useEffect(() => {
    syncProgress();
    window.addEventListener('shield-respondent-change', syncProgress);
    return () => window.removeEventListener('shield-respondent-change', syncProgress);
  }, [currentStep]);

  const steps = [
    {
      num: 1,
      label: 'Pre-Test (Set A)',
      href: '/simulasi?phase=pre_test',
      completed: donePre,
    },
    {
      num: 2,
      label: 'Edukasi Mikro',
      href: '/edukasi',
      completed: doneEdu,
    },
    {
      num: 3,
      label: 'Post-Test (Set B)',
      href: '/simulasi?phase=post_test',
      completed: donePost,
    },
    {
      num: 4,
      label: 'Kuesioner SUS',
      href: '/sus',
      completed: doneSus,
    },
  ];

  return (
    <div className="rounded-2xl border-2 border-[#171717] bg-white p-3.5 shadow-[3px_3px_0px_#171717]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-extrabold uppercase tracking-wider text-[#525252]">
          Alur Evaluasi Responden Berpasangan
        </span>
        {code ? (
          <span className="rounded-md bg-[#C7F464] px-2 py-0.5 font-mono font-extrabold text-[#171717]">
            Peserta Aktif: {code}
          </span>
        ) : (
          <span className="text-[#858585]">Isi Kode Responden di Tahap 1 untuk melacak progres</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((st) => {
          const isCurrent = st.num === currentStep;
          return (
            <Link
              key={st.num}
              href={st.href}
              className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-bold transition ${
                isCurrent
                  ? 'border-[#171717] bg-[#171717] text-[#F4F2ED]'
                  : st.completed
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                  : 'border-[#171717]/15 bg-[#F4F2ED]/60 text-[#525252] hover:border-[#171717]'
              }`}
            >
              {st.completed ? (
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    isCurrent ? 'text-[#C7F464]' : 'text-emerald-700'
                  }`}
                />
              ) : (
                <Circle className="h-4 w-4 shrink-0 opacity-60" />
              )}
              <span className="truncate">
                {st.num}. {st.label}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
