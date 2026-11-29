import {
  AssessmentSummary,
  ModelEvaluationReport,
  PhishingReport,
  ReportStatus,
  ScanLogEntry,
  StaffSession,
  SusSubmission,
} from '@/types/phishing';
import { DEFAULT_EVALUATION_REPORT } from './fallbackEngine';
import { supabase } from './supabase';

const KEY_SESSION = 'shield_id_staff_session_v7';
const KEY_ASSESSMENTS = 'shield_id_assessments_v7';
const KEY_REPORTS = 'shield_id_reports_v7';
const KEY_SUS = 'shield_id_sus_v7';
const KEY_ACTIVE_RESPONDENT = 'shield_id_active_respondent_v7';

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';

export interface ActiveRespondentProfile {
  respondentCode: string;
  respondentName: string;
  partnerGroup: string;
  educationCompleted?: boolean;
}

export function getActiveRespondent(): ActiveRespondentProfile | null {
  if (typeof window === 'undefined') return null;
  const raw = sessionStorage.getItem(KEY_ACTIVE_RESPONDENT);
  return raw ? JSON.parse(raw) : null;
}

export function setActiveRespondent(profile: ActiveRespondentProfile): void {
  if (typeof window === 'undefined') return;
  const prev = getActiveRespondent();
  const merged: ActiveRespondentProfile = {
    ...prev,
    ...profile,
  };
  sessionStorage.setItem(KEY_ACTIVE_RESPONDENT, JSON.stringify(merged));
  window.dispatchEvent(new Event('shield-respondent-change'));
}

export const SUS_QUESTIONS: { id: number; text: string; isPositive: boolean }[] = [
  {
    id: 1,
    text: 'Saya rasa saya akan sering menggunakan aplikasi deteksi phishing dan simulasi ini.',
    isPositive: true,
  },
  {
    id: 2,
    text: 'Saya merasa aplikasi ini terlalu rumit padahal seharusnya bisa dibuat lebih sederhana.',
    isPositive: false,
  },
  {
    id: 3,
    text: 'Saya merasa aplikasi ini mudah digunakan tanpa bantuan teknis khusus.',
    isPositive: true,
  },
  {
    id: 4,
    text: 'Saya membutuhkan bantuan orang teknis untuk dapat menggunakan aplikasi ini.',
    isPositive: false,
  },
  {
    id: 5,
    text: 'Saya merasa berbagai fitur di aplikasi ini (pemindai, simulasi, laporan) terintegrasi dengan baik.',
    isPositive: true,
  },
  {
    id: 6,
    text: 'Saya merasa terlalu banyak ketidakkonsistenan pada tampilan maupun alur aplikasi ini.',
    isPositive: false,
  },
  {
    id: 7,
    text: 'Saya membayangkan kebanyakan orang akan belajar menggunakan aplikasi ini dengan sangat cepat.',
    isPositive: true,
  },
  {
    id: 8,
    text: 'Saya merasa aplikasi ini sangat membingungkan saat digunakan.',
    isPositive: false,
  },
  {
    id: 9,
    text: 'Saya merasa sangat percaya diri saat memeriksa pesan mencurigakan menggunakan aplikasi ini.',
    isPositive: true,
  },
  {
    id: 10,
    text: 'Saya perlu mempelajari banyak hal terlebih dahulu sebelum bisa menggunakan aplikasi ini.',
    isPositive: false,
  },
];

export function calculateSusScore(answers: number[]): { score: number; gradeLabel: string } {
  let sum = 0;
  answers.forEach((val, idx) => {
    const isOdd = idx % 2 === 0;
    sum += isOdd ? val - 1 : 5 - val;
  });
  const score = Number((sum * 2.5).toFixed(1));

  let gradeLabel = 'Kurang (Not Acceptable)';
  if (score >= 85) gradeLabel = 'Sangat Baik / Excellent (Grade A)';
  else if (score >= 70) gradeLabel = 'Baik / Good (Grade B - Acceptable)';
  else if (score >= 51) gradeLabel = 'Cukup / OK (Grade C - Marginal)';

  return { score, gradeLabel };
}

export async function fetchModelMetrics(): Promise<ModelEvaluationReport> {
  if (API_URL) {
    try {
      const res = await fetch(`${API_URL}/api/model-metrics`, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch {
      // fallback
    }
  }
  return DEFAULT_EVALUATION_REPORT;
}

export async function fetchScanLogs(): Promise<ScanLogEntry[]> {
  if (API_URL) {
    try {
      const res = await fetch(`${API_URL}/api/scan-logs?limit=30`, { cache: 'no-store' });
      if (res.ok) return await res.json();
    } catch {
      // fallback
    }
  }
  return [
    {
      id: '1',
      inputSource: 'text',
      inputText: 'Paket J&E gagal kirim, cek foto resi di Lihat_Foto_Resi.pdf.apk',
      heuristicScore: 95,
      nlpScore: 94.2,
      finalScore: 94.52,
      riskLevel: 'berbahaya',
      predictedScamType: 'Modus Distribusi Malware (.APK)',
      createdAt: '2026-11-28 09:10',
    },
    {
      id: '2',
      inputSource: 'ocr_client',
      inputText: 'INFO-BRI: Tarif transaksi berubah Rp150.000/bln, batalkan di http://brii-layanan.xyz/batal',
      heuristicScore: 100,
      nlpScore: 96.1,
      finalScore: 97.66,
      riskLevel: 'berbahaya',
      predictedScamType: 'Modus Pemalsuan Layanan Perbankan',
      createdAt: '2026-11-28 10:25',
    },
  ];
}

export async function promoteReportToCorpus(
  reportId: string
): Promise<ModelEvaluationReport | null> {
  const session = getStaffSession();
  if (API_URL && session) {
    try {
      const res = await fetch(`${API_URL}/api/reports/${reportId}/promote`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        return data.report;
      }
    } catch {
      // fallback
    }
  }

  const current = await fetchReports();
  const updated = current.map((r) =>
    r.id === reportId
      ? {
          ...r,
          status: 'verified_phishing' as ReportStatus,
          promotedToCorpus: true,
          validatedBy: session?.user.fullName || 'Validator',
        }
      : r
  );
  localStorage.setItem(KEY_REPORTS, JSON.stringify(updated));

  const target = updated.find((r) => r.id === reportId);
  if (supabase && target) {
    await supabase.from('shield_reports').upsert({ id: target.id, payload: target });
  }
  return null;
}

export async function retrainModelNow(): Promise<ModelEvaluationReport | null> {
  const session = getStaffSession();
  if (API_URL && session) {
    try {
      const res = await fetch(`${API_URL}/api/retrain-model`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        return data.report;
      }
    } catch {
      // fallback
    }
  }
  return fetchModelMetrics();
}

// --- Manajemen Sesi & Keamanan RBAC ---

export function getStaffSession(): StaffSession | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(KEY_SESSION);
  return raw ? JSON.parse(raw) : null;
}

export function setStaffSession(session: StaffSession): void {
  localStorage.setItem(KEY_SESSION, JSON.stringify(session));
  window.dispatchEvent(new Event('shield-auth-change'));
}

export function clearStaffSession(): void {
  localStorage.removeItem(KEY_SESSION);
  window.dispatchEvent(new Event('shield-auth-change'));
}

export async function loginStaffAccount(email: string, password: string): Promise<StaffSession> {
  if (API_URL) {
    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (res.ok) {
        const session: StaffSession = await res.json();
        setStaffSession(session);
        return session;
      }
      const errData = await res.json().catch(() => ({ detail: 'Login gagal.' }));
      throw new Error(errData.detail || 'Email atau kata sandi salah.');
    } catch (err) {
      if (err instanceof Error && err.message !== 'Failed to fetch') {
        throw err;
      }
    }
  }

  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail === 'admin@shield.id' && password === 'admin123') {
    const offlineSession: StaffSession = {
      token: 'offline-admin-token',
      user: { id: 1, fullName: 'Administrator Sistem', email: cleanEmail, role: 'admin' },
    };
    setStaffSession(offlineSession);
    return offlineSession;
  }
  if (cleanEmail === 'validator@shield.id' && password === 'validator123') {
    const offlineSession: StaffSession = {
      token: 'offline-validator-token',
      user: { id: 2, fullName: 'Validator Keamanan Siber', email: cleanEmail, role: 'validator' },
    };
    setStaffSession(offlineSession);
    return offlineSession;
  }
  throw new Error('Email atau kata sandi staf salah.');
}

export async function changeStaffPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const session = getStaffSession();
  if (!session) throw new Error('Sesi staf tidak ditemukan.');

  if (API_URL) {
    const res = await fetch(`${API_URL}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Gagal mengubah kata sandi.' }));
      throw new Error(err.detail || 'Gagal mengubah kata sandi.');
    }
  }
}

export async function resetTrialResearchData(
  adminPassword: string,
  reseedDemo: boolean
): Promise<void> {
  const session = getStaffSession();
  if (!session) throw new Error('Sesi Administrator diperlukan.');

  if (supabase) {
    await supabase.from('shield_assessments').delete().neq('id', '');
    await supabase.from('shield_sus').delete().neq('id', '');
    await supabase.from('shield_reports').delete().neq('id', '');
  }

  localStorage.removeItem(KEY_ASSESSMENTS);
  localStorage.removeItem(KEY_SUS);
  localStorage.removeItem(KEY_REPORTS);
}

// --- Data Terpusat Supabase & Anti-Duplikasi ---

export async function fetchAssessments(): Promise<AssessmentSummary[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('shield_assessments')
      .select('payload')
      .order('created_at', { ascending: false });

    if (!error && data) {
      const items = data.map((row) => row.payload as AssessmentSummary);
      localStorage.setItem(KEY_ASSESSMENTS, JSON.stringify(items));
      return items;
    }
  }

  const raw = localStorage.getItem(KEY_ASSESSMENTS);
  return raw ? JSON.parse(raw) : [];
}

export async function saveAssessment(item: AssessmentSummary): Promise<void> {
  const normalizedCode = item.respondentCode.trim().toUpperCase();

  if (supabase) {
    const { error } = await supabase.from('shield_assessments').insert({
      id: item.id || `${normalizedCode}-${item.phase}-${Date.now()}`,
      respondent_code: normalizedCode,
      phase: item.phase,
      payload: { ...item, respondentCode: normalizedCode },
    });

    if (error) {
      if (error.code === '23505') {
        throw new Error(
          `Kode responden ${normalizedCode} sudah menyelesaikan sesi ${item.phase}.`
        );
      }
      throw new Error(`Gagal menyimpan ke server: ${error.message}`);
    }
    return;
  }

  const current = await fetchAssessments();
  const duplicate = current.some(
    (a) =>
      a.respondentCode.trim().toUpperCase() === normalizedCode &&
      a.phase === item.phase
  );
  if (duplicate) {
    throw new Error(
      `Kode responden ${normalizedCode} sudah menyelesaikan sesi ${item.phase}.`
    );
  }
  localStorage.setItem(KEY_ASSESSMENTS, JSON.stringify([item, ...current]));
}

export async function fetchReports(): Promise<PhishingReport[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('shield_reports')
      .select('payload')
      .order('created_at', { ascending: false });

    if (!error && data) {
      const items = data.map((row) => row.payload as PhishingReport);
      localStorage.setItem(KEY_REPORTS, JSON.stringify(items));
      return items;
    }
  }

  const raw = localStorage.getItem(KEY_REPORTS);
  return raw ? JSON.parse(raw) : [];
}

export async function addReport(report: PhishingReport): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('shield_reports').insert({
      id: report.id || `RPT-${Date.now()}`,
      payload: report,
    });
    if (!error) return;
  }

  const current = await fetchReports();
  localStorage.setItem(KEY_REPORTS, JSON.stringify([report, ...current]));
}

export async function updateReportStatus(
  id: string,
  status: ReportStatus,
  validatorNotes: string
): Promise<void> {
  const session = getStaffSession();
  const current = await fetchReports();
  const updated = current.map((r) =>
    r.id === id
      ? {
          ...r,
          status,
          validatorNotes,
          validatedBy: session?.user.fullName || 'Validator',
        }
      : r
  );
  localStorage.setItem(KEY_REPORTS, JSON.stringify(updated));

  const target = updated.find((r) => r.id === id);
  if (supabase && target) {
    await supabase.from('shield_reports').upsert({ id: target.id, payload: target });
  }
}

export async function fetchSusSubmissions(): Promise<SusSubmission[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('shield_sus')
      .select('payload')
      .order('created_at', { ascending: false });

    if (!error && data) {
      const items = data.map((row) => row.payload as SusSubmission);
      localStorage.setItem(KEY_SUS, JSON.stringify(items));
      return items;
    }
  }

  const raw = localStorage.getItem(KEY_SUS);
  return raw ? JSON.parse(raw) : [];
}

export async function saveSusSubmission(sub: SusSubmission): Promise<void> {
  const normalizedCode = sub.respondentCode.trim().toUpperCase();

  if (supabase) {
    const { error } = await supabase.from('shield_sus').insert({
      id: sub.id || `SUS-${normalizedCode}-${Date.now()}`,
      respondent_code: normalizedCode,
      payload: { ...sub, respondentCode: normalizedCode },
    });

    if (error) {
      if (error.code === '23505') {
        throw new Error(`Kode responden ${normalizedCode} sudah mengisi kuesioner SUS.`);
      }
      throw new Error(`Gagal menyimpan SUS ke server: ${error.message}`);
    }
    return;
  }

  const current = await fetchSusSubmissions();
  const duplicate = current.some(
    (s) => s.respondentCode.trim().toUpperCase() === normalizedCode
  );
  if (duplicate) {
    throw new Error(`Kode responden ${normalizedCode} sudah mengisi kuesioner SUS.`);
  }
  localStorage.setItem(KEY_SUS, JSON.stringify([sub, ...current]));
}