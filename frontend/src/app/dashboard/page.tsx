'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  TrendingUp,
  Award,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  RefreshCw,
  Cpu,
  DatabaseZap,
  FileSpreadsheet,
  FileText,
  Sigma,
  ScanSearch,
  KeyRound,
  RotateCcw,
} from 'lucide-react';
import {
  AssessmentSummary,
  ModelEvaluationReport,
  PhishingReport,
  ReportStatus,
  ScanLogEntry,
  StaffSession,
  SusSubmission,
} from '@/types/phishing';
import {
  changeStaffPassword,
  fetchAssessments,
  fetchModelMetrics,
  fetchReports,
  fetchScanLogs,
  fetchSusSubmissions,
  getStaffSession,
  promoteReportToCorpus,
  resetTrialResearchData,
  retrainModelNow,
  updateReportStatus,
} from '@/lib/storageStore';
import {
  DEFAULT_EVALUATION_REPORT,
  computePairedNGain,
  computeStatisticalSignificance,
  computeSusReliability,
} from '@/lib/fallbackEngine';
import { exportNeatCsvReport, exportNeatPdfReport } from '@/lib/reportExporter';

export default function AdminValidatorDashboard() {
  const router = useRouter();
  const [session, setSession] = useState<StaffSession | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  const [assessments, setAssessments] = useState<AssessmentSummary[]>([]);
  const [reports, setReports] = useState<PhishingReport[]>([]);
  const [susList, setSusList] = useState<SusSubmission[]>([]);
  const [scanLogs, setScanLogs] = useState<ScanLogEntry[]>([]);
  const [modelMetrics, setModelMetrics] = useState<ModelEvaluationReport>(
    DEFAULT_EVALUATION_REPORT
  );
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // Kontrol Lapangan & Keamanan Akun
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [resetConfirmPwd, setResetConfirmPwd] = useState('');
  const [reseedDemo, setReseedDemo] = useState(false);

  const loadAllData = async () => {
    setIsRefreshing(true);
    const [asmData, repData, susData, metricsData, logsData] = await Promise.all([
      fetchAssessments(),
      fetchReports(),
      fetchSusSubmissions(),
      fetchModelMetrics(),
      fetchScanLogs(),
    ]);
    setAssessments(asmData);
    setReports(repData);
    setSusList(susData);
    setModelMetrics(metricsData);
    setScanLogs(logsData);
    setIsRefreshing(false);
  };

  useEffect(() => {
    const currentSession = getStaffSession();
    if (!currentSession) {
      router.replace('/login');
      return;
    }
    setSession(currentSession);
    setIsCheckingAuth(false);
    loadAllData();
  }, [router]);

  if (isCheckingAuth || !session) {
    return (
      <div className="flex min-h-[300px] items-center justify-center text-sm font-bold text-[#525252]">
        Memverifikasi hak akses RBAC...
      </div>
    );
  }

  const isAdmin = session.user.role === 'admin';

  const preTests = assessments.filter((a) => a.phase === 'pre_test');
  const postTests = assessments.filter((a) => a.phase === 'post_test');

  const avgPre = preTests.length
    ? Number(
        (preTests.reduce((acc, item) => acc + item.scorePercentage, 0) / preTests.length).toFixed(1)
      )
    : 0;
  const avgPost = postTests.length
    ? Number(
        (postTests.reduce((acc, item) => acc + item.scorePercentage, 0) / postTests.length).toFixed(
          1
        )
      )
    : 0;

  const pairedNGainList = computePairedNGain(assessments, susList);
  const statSignificance = computeStatisticalSignificance(pairedNGainList);
  const susReliability = computeSusReliability(susList);

  const avgNGain = pairedNGainList.length
    ? Number(
        (
          pairedNGainList.reduce((acc, item) => acc + item.nGain, 0) / pairedNGainList.length
        ).toFixed(2)
      )
    : 0;

  const avgPreTimeSec = pairedNGainList.length
    ? Number(
        (
          pairedNGainList.reduce((acc, item) => acc + item.preResponseSec, 0) /
          pairedNGainList.length
        ).toFixed(1)
      )
    : 0;

  const avgPostTimeSec = pairedNGainList.length
    ? Number(
        (
          pairedNGainList.reduce((acc, item) => acc + item.postResponseSec, 0) /
          pairedNGainList.length
        ).toFixed(1)
      )
    : 0;

  const avgSus = susList.length
    ? Number((susList.reduce((acc, item) => acc + item.susScore, 0) / susList.length).toFixed(1))
    : 0;

  const pendingReportsCount = reports.filter((r) => r.status === 'pending').length;
  const hybridStats = modelMetrics.models.hybrid_engine;

  const dangerScansCount = scanLogs.filter((s) => s.riskLevel === 'berbahaya').length;
  const warnScansCount = scanLogs.filter((s) => s.riskLevel === 'waspada').length;
  const safeScansCount = scanLogs.filter((s) => s.riskLevel === 'aman').length;
  const totalScans = Math.max(scanLogs.length, 1);

  const showNotice = (msg: string) => {
    setActionError('');
    setActionNotice(msg);
    setTimeout(() => setActionNotice(''), 4500);
  };

  const showError = (msg: string) => {
    setActionNotice('');
    setActionError(msg);
    setTimeout(() => setActionError(''), 5000);
  };

  const handleModerate = async (id: string, status: ReportStatus) => {
    const note =
      noteInputs[id]?.trim() ||
      (status === 'verified_phishing'
        ? 'Terverifikasi mengandung indikator rekayasa sosial / tautan berbahaya.'
        : 'Pesan aman / tidak ditemukan indikasi penipuan.');
    await updateReportStatus(id, status, note);
    const updatedReports = await fetchReports();
    setReports(updatedReports);
    showNotice('Status laporan berhasil diperbarui.');
  };

  const handlePromoteToCorpus = async (id: string) => {
    const updatedMetrics = await promoteReportToCorpus(id);
    if (updatedMetrics) setModelMetrics(updatedMetrics);
    const updatedReports = await fetchReports();
    setReports(updatedReports);
    showNotice(
      'Sampel berhasil ditambahkan ke korpus persisten & CSV, lalu model NLP dilatih ulang!'
    );
  };

  const handleManualRetrain = async () => {
    setIsRefreshing(true);
    const updatedMetrics = await retrainModelNow();
    if (updatedMetrics) setModelMetrics(updatedMetrics);
    setIsRefreshing(false);
    showNotice('Model TF-IDF + Logistic Regression berhasil dilatih ulang dari korpus terbaru.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await changeStaffPassword(currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      showNotice('Kata sandi akun staf berhasil diperbarui.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    }
  };

  const handleResetTrialData = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await resetTrialResearchData(resetConfirmPwd, reseedDemo);
      setResetConfirmPwd('');
      await loadAllData();
      showNotice(
        reseedDemo
          ? 'Database berhasil direset ke 3 sampel demo awal.'
          : 'Seluruh data simulasi uji coba telah dikosongkan dan siap untuk pengambilan data lapangan.'
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal mereset data uji coba.');
    }
  };

  const buildExportPayload = () => ({
    pairedRecords: pairedNGainList,
    stats: statSignificance,
    susReliability,
    avgPre,
    avgPost,
    avgNGain,
    avgPreTimeSec,
    avgPostTimeSec,
    avgSus,
    susCount: susList.length,
    modelMetrics,
    reports,
    scanLogs,
    exportedBy: session.user.fullName,
  });

  const handleExportCsv = () => {
    exportNeatCsvReport(buildExportPayload());
    showNotice('File CSV rapi (siap buka di Microsoft Excel per kolom) berhasil diunduh.');
  };

  const handleExportPdf = () => {
    exportNeatPdfReport(buildExportPayload());
    showNotice('Laporan PDF terstruktur (A4 siap cetak) berhasil dibuat dan diunduh.');
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#171717] bg-[#C7F464] px-3 py-1 text-xs font-bold uppercase tracking-wider">
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>
              Sesi Aktif: {session.user.fullName} ({isAdmin ? 'Administrator' : 'Validator Keamanan'})
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {isAdmin
              ? 'Dashboard Analitik, Reliabilitas Instrumen & Evaluasi Model NLP'
              : 'Workspace Moderasi & Active Learning Validator'}
          </h1>
        </div>

        <button
          type="button"
          onClick={loadAllData}
          disabled={isRefreshing}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-[#171717] bg-white px-4 py-2 text-xs font-extrabold hover:bg-[#F4F2ED]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Segarkan Data Server</span>
        </button>
      </div>

      {actionNotice && (
        <div className="rounded-xl border-2 border-[#171717] bg-[#C7F464] px-4 py-3 text-xs font-extrabold text-[#171717]">
          {actionNotice}
        </div>
      )}

      {actionError && (
        <div className="rounded-xl border-2 border-rose-700 bg-rose-50 px-4 py-3 text-xs font-extrabold text-rose-900">
          {actionError}
        </div>
      )}

      {/* KPI Ringkasan */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border-2 border-[#171717] bg-white p-4 shadow-[3px_3px_0px_#171717]">
          <div className="flex items-center justify-between text-xs font-bold text-[#858585]">
            <span>PRE-TEST → POST-TEST</span>
            <Users className="h-4 w-4 text-[#171717]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold">
            {avgPre}% → {avgPost}%
          </p>
          <p className="mt-1 text-xs font-bold text-emerald-700">
            N-Gain: {avgNGain} • Waktu: {avgPreTimeSec}s → {avgPostTimeSec}s
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#171717] bg-white p-4 shadow-[3px_3px_0px_#171717]">
          <div className="flex items-center justify-between text-xs font-bold text-[#858585]">
            <span>SKOR SUS & CRONBACH α</span>
            <Award className="h-4 w-4 text-[#171717]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold">
            {avgSus} <span className="text-sm font-bold">(α = {susReliability.cronbachAlpha})</span>
          </p>
          <p className="mt-1 text-xs text-[#525252]">
            {susReliability.reliabilityLabel} ({susList.length} resp.)
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#171717] bg-white p-4 shadow-[3px_3px_0px_#171717]">
          <div className="flex items-center justify-between text-xs font-bold text-[#858585]">
            <span>AKURASI HYBRID NLP</span>
            <Cpu className="h-4 w-4 text-[#171717]" />
          </div>
          <p className="mt-2 text-3xl font-extrabold">{hybridStats.accuracy}%</p>
          <p className="mt-1 text-xs text-[#525252]">
            F1-Score: {hybridStats.f1_score}% ({modelMetrics.dataset_summary.total_samples} korpus)
          </p>
        </div>

        <div className="rounded-2xl border-2 border-[#171717] bg-white p-4 shadow-[3px_3px_0px_#171717]">
          <div className="flex items-center justify-between text-xs font-bold text-[#858585]">
            <span>TOTAL PEMINDAIAN LOG</span>
            <TrendingUp className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-3xl font-extrabold">{scanLogs.length}</p>
          <p className="mt-1 text-xs text-[#525252]">
            {dangerScansCount} berbahaya • {pendingReportsCount} laporan pending
          </p>
        </div>
      </div>

      {isAdmin ? (
        <div className="space-y-6">
          {/* Tabel Berpasangan, N-Gain & Waktu Respons */}
          <div className="overflow-hidden rounded-2xl border-2 border-[#171717] bg-white shadow-[4px_4px_0px_#171717]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#171717] bg-[#F4F2ED] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-extrabold">
                  1. Rekap Evaluasi Berpasangan, Kecepatan Respons & N-Gain
                </h2>
                <p className="text-xs text-[#525252]">
                  Dipasangkan otomatis berdasarkan Kode Responden (RSP-XXX) untuk uji statistik Bab IV.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#171717] bg-white px-3.5 py-2 text-xs font-extrabold text-[#171717] transition hover:bg-[#F4F2ED]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  <span>Unduh Excel / CSV Rapi</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#171717] bg-[#C7F464] px-3.5 py-2 text-xs font-extrabold text-[#171717] transition hover:bg-[#b8e852]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Unduh Laporan PDF</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#171717]/15 bg-[#F4F2ED]/50 font-bold uppercase text-[#525252]">
                  <tr>
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Nama Responden</th>
                    <th className="px-4 py-3">Pre-Test</th>
                    <th className="px-4 py-3">Post-Test</th>
                    <th className="px-4 py-3">Selisih</th>
                    <th className="px-4 py-3">Skor N-Gain</th>
                    <th className="px-4 py-3">Waktu (Pre → Post)</th>
                    <th className="px-4 py-3">Skor SUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171717]/10">
                  {pairedNGainList.map((row) => (
                    <tr key={row.respondentCode} className="hover:bg-[#F4F2ED]/40">
                      <td className="px-4 py-3 font-mono font-extrabold">{row.respondentCode}</td>
                      <td className="px-4 py-3 font-bold">
                        {row.respondentName}
                        <span className="block text-[10px] font-normal text-[#525252]">
                          {row.partnerGroup}
                        </span>
                      </td>
                      <td className="px-4 py-3">{row.preScore}%</td>
                      <td className="px-4 py-3 font-bold">{row.postScore}%</td>
                      <td className="px-4 py-3 font-bold text-emerald-700">
                        {row.gainDelta >= 0 ? `+${row.gainDelta}%` : `${row.gainDelta}%`}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-[#C7F464] px-2 py-0.5 font-extrabold text-[#171717]">
                          {row.nGain} ({row.nGainCategory})
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {row.preResponseSec}s → {row.postResponseSec}s
                        <span
                          className={`ml-1.5 text-[10px] font-bold ${
                            row.timeDeltaSec <= 0 ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          ({row.timeDeltaSec > 0 ? `+${row.timeDeltaSec}s` : `${row.timeDeltaSec}s`})
                        </span>
                      </td>
                      <td className="px-4 py-3 font-bold">
                        {row.susScore !== null ? row.susScore : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Kartu Uji Signifikansi & Reliabilitas SUS (Cronbach's Alpha) */}
          <div className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#C7F464]">
                  <Sigma className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold">
                    2. Uji Signifikansi Statistik & Reliabilitas Kuesioner SUS (Bab IV)
                  </h2>
                  <p className="text-xs text-[#525252]">
                    Paired Sample t-Test, Wilcoxon Signed-Rank, serta koefisien Cronbach&apos;s Alpha
                    10 butir SUS.
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  statSignificance.isSignificant
                    ? 'border border-emerald-700 bg-emerald-100 text-emerald-950'
                    : 'border border-amber-700 bg-amber-100 text-amber-950'
                }`}
              >
                {statSignificance.isSignificant
                  ? 'Signifikan (p < 0,05)'
                  : 'Belum Signifikan (α = 0,05)'}
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5 rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/70 p-4 text-xs">
                <span className="block font-extrabold uppercase tracking-wider text-[#525252]">
                  Paired Sample t-Test
                </span>
                <p className="text-base font-extrabold text-[#171717]">
                  t = {statSignificance.tStatistic} (df = {statSignificance.df}) • p ={' '}
                  {statSignificance.tPValue}
                </p>
                <p className="text-[#525252]">
                  Selisih rata-rata: +{statSignificance.meanDiff}% (SD = {statSignificance.sdDiff})
                </p>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/70 p-4 text-xs">
                <span className="block font-extrabold uppercase tracking-wider text-[#525252]">
                  Wilcoxon Signed-Rank Test
                </span>
                <p className="text-base font-extrabold text-[#171717]">
                  W+ = {statSignificance.wilcoxonWPlus} • z = {statSignificance.wilcoxonZ} • p ={' '}
                  {statSignificance.wilcoxonPValue}
                </p>
                <p className="text-[#525252]">Uji non-parametrik bebas asumsi distribusi normal.</p>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/70 p-4 text-xs">
                <span className="block font-extrabold uppercase tracking-wider text-[#525252]">
                  Reliabilitas SUS (Cronbach&apos;s α)
                </span>
                <p className="text-base font-extrabold text-[#171717]">
                  α = {susReliability.cronbachAlpha} (N = {susReliability.nRespondents})
                </p>
                <p className="text-[#525252]">{susReliability.reliabilityLabel}</p>
              </div>
            </div>

            {/* Rincian Rata-rata Skor per Butir SUS (P1 - P10) */}
            <div className="space-y-2">
              <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#525252]">
                Profil Skor Kontribusi per Butir Pernyataan SUS (Skala 0 – 4):
              </span>
              <div className="grid grid-cols-5 gap-2 sm:grid-cols-10">
                {susReliability.itemMeans.map((item) => (
                  <div
                    key={item.itemLabel}
                    className="rounded-lg border border-[#171717]/15 bg-[#F4F2ED] p-2 text-center text-xs"
                  >
                    <span className="block text-[10px] font-bold text-[#525252]">
                      {item.itemLabel}
                    </span>
                    <span className="font-extrabold text-[#171717]">{item.adjustedScore}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Evaluasi Algoritma & Confusion Matrix (Bab IV) */}
          <div className="rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold">
                  3. Evaluasi Performa Algoritma & Confusion Matrix (Data Bab IV)
                </h2>
                <p className="text-xs text-[#525252]">
                  Pengujian terstratifikasi ({modelMetrics.dataset_summary.split_ratio}) pada{' '}
                  {modelMetrics.dataset_summary.total_samples} pesan Bahasa Indonesia (
                  {modelMetrics.dataset_summary.test_size} data uji).
                </p>
              </div>
              <button
                type="button"
                onClick={handleManualRetrain}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#171717] bg-white px-3.5 py-2 text-xs font-extrabold hover:bg-[#C7F464]"
              >
                <DatabaseZap className="h-3.5 w-3.5" />
                <span>Latih Ulang Model NLP</span>
              </button>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="overflow-x-auto lg:col-span-7">
                <table className="w-full rounded-xl border border-[#171717]/20 text-left text-xs">
                  <thead className="bg-[#F4F2ED] font-extrabold text-[#171717]">
                    <tr>
                      <th className="px-3 py-2.5">Pendekatan Deteksi</th>
                      <th className="px-3 py-2.5">Accuracy</th>
                      <th className="px-3 py-2.5">Precision</th>
                      <th className="px-3 py-2.5">Recall</th>
                      <th className="px-3 py-2.5">F1-Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#171717]/10">
                    <tr>
                      <td className="px-3 py-2.5 font-semibold">Keyword-Only Baseline</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.keyword_baseline.accuracy}%</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.keyword_baseline.precision}%</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.keyword_baseline.recall}%</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.keyword_baseline.f1_score}%</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2.5 font-semibold">NLP-Only (TF-IDF + LogReg)</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.nlp_only.accuracy}%</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.nlp_only.precision}%</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.nlp_only.recall}%</td>
                      <td className="px-3 py-2.5">{modelMetrics.models.nlp_only.f1_score}%</td>
                    </tr>
                    <tr className="bg-[#C7F464]/45 font-extrabold">
                      <td className="px-3 py-2.5">Hybrid SHIELD.ID (Heuristik + NLP)</td>
                      <td className="px-3 py-2.5">{hybridStats.accuracy}%</td>
                      <td className="px-3 py-2.5">{hybridStats.precision}%</td>
                      <td className="px-3 py-2.5">{hybridStats.recall}%</td>
                      <td className="px-3 py-2.5">{hybridStats.f1_score}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/60 p-4 lg:col-span-5">
                <span className="mb-2.5 block text-xs font-extrabold uppercase tracking-wider text-[#525252]">
                  Confusion Matrix — Hybrid Engine (N={modelMetrics.dataset_summary.test_size})
                </span>
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="rounded-lg border border-emerald-600/30 bg-emerald-50 p-2.5">
                    <span className="block text-[10px] font-bold text-emerald-800">
                      True Negative (TN)
                    </span>
                    <span className="text-lg font-extrabold text-emerald-950">
                      {hybridStats.confusion_matrix.tn}
                    </span>
                    <span className="block text-[10px] text-emerald-700">Aman → Aman</span>
                  </div>
                  <div className="rounded-lg border border-amber-600/30 bg-amber-50 p-2.5">
                    <span className="block text-[10px] font-bold text-amber-800">
                      False Positive (FP)
                    </span>
                    <span className="text-lg font-extrabold text-amber-950">
                      {hybridStats.confusion_matrix.fp}
                    </span>
                    <span className="block text-[10px] text-amber-700">Aman → Phishing</span>
                  </div>
                  <div className="rounded-lg border border-rose-600/30 bg-rose-50 p-2.5">
                    <span className="block text-[10px] font-bold text-rose-800">
                      False Negative (FN)
                    </span>
                    <span className="text-lg font-extrabold text-rose-950">
                      {hybridStats.confusion_matrix.fn}
                    </span>
                    <span className="block text-[10px] text-rose-700">Phishing → Aman</span>
                  </div>
                  <div className="rounded-lg border border-[#171717] bg-[#C7F464] p-2.5">
                    <span className="block text-[10px] font-bold text-[#171717]">
                      True Positive (TP)
                    </span>
                    <span className="text-lg font-extrabold text-[#171717]">
                      {hybridStats.confusion_matrix.tp}
                    </span>
                    <span className="block text-[10px] text-[#171717]">Phishing → Phishing</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Panel Log Pemindaian Real-Time */}
          <div className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#171717] bg-[#F4F2ED]">
                <ScanSearch className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold">
                  4. Telemetri Log Pemindaian Pengguna ({scanLogs.length} Rekaman)
                </h2>
                <p className="text-xs text-[#525252]">
                  Distribusi kategori ancaman dari seluruh pengujian teks, tangkapan layar OCR, dan
                  QR Code.
                </p>
              </div>
            </div>

            <div className="grid gap-3 text-xs sm:grid-cols-3">
              <div className="space-y-1.5 rounded-xl border border-rose-600/25 bg-rose-50/70 p-3">
                <div className="flex justify-between font-bold text-rose-900">
                  <span>Berbahaya (≥ 70%)</span>
                  <span>
                    {dangerScansCount} ({Math.round((dangerScansCount / totalScans) * 100)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-rose-200">
                  <div
                    className="h-full bg-rose-600"
                    style={{ width: `${(dangerScansCount / totalScans) * 100}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-amber-600/25 bg-amber-50/70 p-3">
                <div className="flex justify-between font-bold text-amber-900">
                  <span>Waspada (35–69%)</span>
                  <span>
                    {warnScansCount} ({Math.round((warnScansCount / totalScans) * 100)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-amber-200">
                  <div
                    className="h-full bg-amber-500"
                    style={{ width: `${(warnScansCount / totalScans) * 100}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-emerald-600/25 bg-emerald-50/70 p-3">
                <div className="flex justify-between font-bold text-emerald-900">
                  <span>Aman (&lt; 35%)</span>
                  <span>
                    {safeScansCount} ({Math.round((safeScansCount / totalScans) * 100)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200">
                  <div
                    className="h-full bg-emerald-600"
                    style={{ width: `${(safeScansCount / totalScans) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#171717]/15 bg-[#F4F2ED]/60 font-bold uppercase text-[#525252]">
                  <tr>
                    <th className="px-3 py-2.5">Waktu</th>
                    <th className="px-3 py-2.5">Sumber</th>
                    <th className="px-3 py-2.5">Cuplikan Konten</th>
                    <th className="px-3 py-2.5">Skor Akhir</th>
                    <th className="px-3 py-2.5">Klasifikasi Modus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#171717]/10">
                  {scanLogs.slice(0, 10).map((log) => (
                    <tr key={log.id} className="hover:bg-[#F4F2ED]/40">
                      <td className="whitespace-nowrap px-3 py-2.5 text-[#525252]">
                        {log.createdAt}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="rounded bg-[#F4F2ED] px-2 py-0.5 font-mono text-[10px] font-bold uppercase">
                          {log.inputSource}
                        </span>
                      </td>
                      <td className="max-w-md truncate px-3 py-2.5 font-medium">
                        {log.inputText}
                      </td>
                      <td className="px-3 py-2.5 font-extrabold">{log.finalScore}%</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            log.riskLevel === 'berbahaya'
                              ? 'bg-rose-100 text-rose-800'
                              : log.riskLevel === 'waspada'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {log.predictedScamType}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Kontrol Administrasi Lapangan: Reset Data Latihan & Ubah Kata Sandi */}
          <div className="grid gap-6 md:grid-cols-2">
            <form
              onSubmit={handleResetTrialData}
              className="space-y-3.5 rounded-2xl border-2 border-[#171717] bg-white p-5 shadow-[4px_4px_0px_#171717]"
            >
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-rose-700" />
                <h3 className="text-sm font-extrabold">
                  Persiapan Lapangan: Reset Data Uji Coba
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-[#525252]">
                Bersihkan data simulasi sebelum pengambilan data responden nyata dimulai (korpus
                latih NLP tetap aman).
              </p>
              <input
                type="password"
                required
                value={resetConfirmPwd}
                onChange={(e) => setResetConfirmPwd(e.target.value)}
                placeholder="Masukkan kata sandi Admin untuk konfirmasi..."
                className="w-full rounded-xl border border-[#171717]/25 bg-[#F4F2ED]/50 px-3 py-2 text-xs focus:border-[#171717] focus:bg-white focus:outline-none"
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-[#525252]">
                <input
                  type="checkbox"
                  checked={reseedDemo}
                  onChange={(e) => setReseedDemo(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#171717]"
                />
                <span>Isi kembali 3 sampel responden demo awal setelah reset</span>
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#171717] bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Eksekusi Reset Data</span>
              </button>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="space-y-3.5 rounded-2xl border-2 border-[#171717] bg-white p-5 shadow-[4px_4px_0px_#171717]"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4" />
                <h3 className="text-sm font-extrabold">Keamanan Akun Staf: Ubah Kata Sandi</h3>
              </div>
              <p className="text-xs leading-relaxed text-[#525252]">
                Ganti kata sandi bawaan sebelum tautan aplikasi dibagikan ke responden publik.
              </p>
              <input
                type="password"
                required
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                placeholder="Kata sandi saat ini..."
                className="w-full rounded-xl border border-[#171717]/25 bg-[#F4F2ED]/50 px-3 py-2 text-xs focus:border-[#171717] focus:bg-white focus:outline-none"
              />
              <input
                type="password"
                required
                minLength={6}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="Kata sandi baru (minimal 6 karakter)..."
                className="w-full rounded-xl border border-[#171717]/25 bg-[#F4F2ED]/50 px-3 py-2 text-xs focus:border-[#171717] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#171717] bg-[#171717] px-4 py-2 text-xs font-extrabold text-[#F4F2ED] hover:bg-[#171717]/90"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#C7F464]" />
                <span>Simpan Kata Sandi Baru</span>
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Workspace Khusus Validator Keamanan + Active Learning Retrain */
        <div className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-6 shadow-[4px_4px_0px_#171717]">
          <div>
            <h2 className="text-base font-extrabold">
              Antrean Moderasi & Active Learning Korpus NLP ({pendingReportsCount} Menunggu)
            </h2>
            <p className="text-xs text-[#525252]">
              Laporan yang terverifikasi sebagai phishing langsung disimpan ke korpus persisten &{' '}
              <code className="font-mono font-bold">phishing_corpus_id.csv</code> untuk melatih
              ulang model deteksi.
            </p>
          </div>

          <div className="space-y-4">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="space-y-3 rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold">{rep.reporterName}</span>
                    <span className="mx-1.5 text-xs text-[#858585]">•</span>
                    <span className="text-xs text-[#525252]">{rep.partnerGroup}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rep.promotedToCorpus && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#171717] bg-[#C7F464] px-2.5 py-0.5 text-[11px] font-extrabold text-[#171717]">
                        <DatabaseZap className="h-3 w-3" />
                        Masuk Korpus NLP
                      </span>
                    )}
                    {rep.status === 'verified_phishing' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Terverifikasi Phishing ({rep.validatedBy || session.user.fullName})
                      </span>
                    ) : rep.status === 'rejected_safe' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        <XCircle className="h-3.5 w-3.5" />
                        Ditolak / Aman ({rep.validatedBy || session.user.fullName})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                        <Clock className="h-3.5 w-3.5" />
                        Menunggu Keputusan
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#171717]/15 bg-white p-3 text-xs leading-relaxed">
                  {rep.rawContent}
                </div>

                <div className="flex flex-col gap-2 lg:flex-row">
                  <input
                    type="text"
                    value={noteInputs[rep.id] ?? rep.validatorNotes}
                    onChange={(e) =>
                      setNoteInputs((prev) => ({ ...prev, [rep.id]: e.target.value }))
                    }
                    placeholder="Tambahkan catatan teknis validator (opsional)..."
                    className="flex-1 rounded-xl border border-[#171717]/25 bg-white px-3 py-2 text-xs focus:border-[#171717] focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleModerate(rep.id, 'verified_phishing')}
                      className="rounded-xl border-2 border-[#171717] bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700"
                    >
                      Verifikasi Phishing
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModerate(rep.id, 'rejected_safe')}
                      className="rounded-xl border-2 border-[#171717] bg-white px-3 py-2 text-xs font-bold text-[#171717] hover:bg-[#F4F2ED]"
                    >
                      Tandai Aman
                    </button>
                    {!rep.promotedToCorpus && (
                      <button
                        type="button"
                        onClick={() => handlePromoteToCorpus(rep.id)}
                        className="inline-flex items-center gap-1 rounded-xl border-2 border-[#171717] bg-[#C7F464] px-3 py-2 text-xs font-extrabold text-[#171717] hover:bg-[#b8e852]"
                      >
                        <DatabaseZap className="h-3.5 w-3.5" />
                        <span>Masukkan ke Korpus & Retrain</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
