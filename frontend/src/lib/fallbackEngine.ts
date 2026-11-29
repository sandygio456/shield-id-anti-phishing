import {
  AssessmentSummary,
  ModelEvaluationReport,
  PairedNGainRecord,
  ScanResult,
  SimulationScenario,
  StatisticalTestResult,
  SusReliabilityResult,
  SusSubmission,
} from '@/types/phishing';

const TRIGGER_WORDS = [
  'apk', 'undangan', 'resi', 'paket', 'blokir', 'rekening',
  'tarif', 'verifikasi', 'hadiah', 'selamat', 'mendesak',
  'segera', 'pin', 'otp', 'klik', 'mutasi', 'bansos'
];

export const DEFAULT_EVALUATION_REPORT: ModelEvaluationReport = {
  dataset_summary: {
    total_samples: 260,
    phishing_samples: 130,
    normal_samples: 130,
    train_size: 195,
    test_size: 65,
    split_ratio: '75% Latih / 25% Uji (Stratified)',
  },
  models: {
    keyword_baseline: {
      accuracy: 80.0,
      precision: 100.0,
      recall: 59.38,
      f1_score: 74.51,
      confusion_matrix: { tn: 33, fp: 0, fn: 13, tp: 19 },
    },
    nlp_only: {
      accuracy: 96.92,
      precision: 96.88,
      recall: 96.88,
      f1_score: 96.88,
      confusion_matrix: { tn: 32, fp: 1, fn: 1, tp: 31 },
    },
    hybrid_engine: {
      accuracy: 98.46,
      precision: 96.97,
      recall: 100.0,
      f1_score: 98.46,
      confusion_matrix: { tn: 32, fp: 1, fn: 0, tp: 32 },
    },
  },
};

export function runClientFallbackScan(rawText: string): ScanResult {
  const normalized = rawText.replace(/\[dot\]|\(dot\)|\[\.\]/gi, '.');
  const urlRegex = /https?:\/\/[^\s]+/gi;
  const extracted_urls = normalized.match(urlRegex) || [];

  let heuristic_score = 0;
  const explanation_flags: string[] = [];
  let criticalOverride = false;

  if (/\.(pdf|doc|docx|jpg|jpeg|png|xls|xlsx)\.(apk|exe|bat|scr)\b/i.test(normalized)) {
    heuristic_score += 95;
    criticalOverride = true;
    explanation_flags.push(
      'Terdeteksi teknik kamuflase ekstensi ganda (mis. .pdf.apk / .jpg.exe) untuk menipu pengguna.'
    );
  } else if (/\.(apk|exe|bat|scr)\b/i.test(normalized)) {
    heuristic_score += 85;
    criticalOverride = true;
    explanation_flags.push(
      'Terdeteksi penyebutan atau tautan berkas instalasi berbahaya (.apk/.exe).'
    );
  }

  extracted_urls.forEach((url) => {
    if (url.toLowerCase().startsWith('http://')) {
      heuristic_score += 25;
      explanation_flags.push(`Tautan menggunakan protokol HTTP tidak terenkripsi: ${url}`);
    }
    const domainPart = url.replace(/^https?:\/\//i, '').split('/')[0];
    // Deteksi IDN Homograph / Punycode atau karakter non-ASCII dalam domain
    if (/xn--/i.test(domainPart) || /[^\x00-\x7F]/.test(domainPart)) {
      heuristic_score += 65;
      criticalOverride = true;
      explanation_flags.push(
        `Terdeteksi domain IDN Homograph (${domainPart}) yang menyisipkan karakter mirip huruf Latin.`
      );
    }
    if (/bit\.ly|tinyurl\.com|s\.id|cutt\.ly|is\.gd|rb\.gy/i.test(url)) {
      heuristic_score += 25;
      explanation_flags.push('Menggunakan pemendek tautan yang menyembunyikan domain tujuan asli.');
    }
    if (/\.(xyz|top|click|icu|vip|loan)\b/i.test(url)) {
      heuristic_score += 25;
      explanation_flags.push('Domain menggunakan ekstensi TLD berisiko tinggi.');
    }
    if (
      /bcaa|brii|mandirii|bnii|jne-cek|dana-kaget|ovo-gratis|gopay-aman|kemensos|etle-polri|token-pln/i.test(
        url
      )
    ) {
      heuristic_score += 50;
      criticalOverride = true;
      explanation_flags.push(
        'Indikasi typosquatting atau pemalsuan domain instansi/perbankan/e-wallet resmi.'
      );
    }
  });

  heuristic_score = Math.min(heuristic_score, 100);

  const lowerText = normalized.toLowerCase();
  const highlighted_keywords = TRIGGER_WORDS.filter((word) =>
    new RegExp(`\\b${word}\\b`, 'i').test(lowerText)
  );

  const nlp_score = Math.min(
    Math.round((highlighted_keywords.length / 4) * 85 + (extracted_urls.length > 0 ? 15 : 0)),
    98
  );

  let final_score =
    heuristic_score > 0
      ? Math.max(nlp_score, 0.4 * heuristic_score + 0.6 * nlp_score)
      : nlp_score;

  if (criticalOverride && final_score < 85) {
    final_score = 85;
  }

  final_score = Number(Math.min(final_score, 100).toFixed(2));

  let risk_level: ScanResult['risk_level'] = 'aman';
  if (final_score >= 70) risk_level = 'berbahaya';
  else if (final_score >= 35) risk_level = 'waspada';

  let predicted_scam_type = 'Pesan Normal / Informatif';
  if (risk_level !== 'aman') {
    if (/apk|undangan|resi|paket/i.test(lowerText)) {
      predicted_scam_type = 'Modus Distribusi Malware (.APK)';
    } else if (/blokir|tarif|rekening|mutasi/i.test(lowerText)) {
      predicted_scam_type = 'Modus Pemalsuan Layanan Perbankan';
    } else {
      predicted_scam_type = 'Rekayasa Sosial / Tautan Mencurigakan';
    }
  }

  if (explanation_flags.length === 0 && risk_level === 'aman') {
    explanation_flags.push('Tidak ditemukan pola tautan berbahaya maupun kata kunci tekanan psikologis.');
  }

  return {
    extracted_urls,
    heuristic_score,
    nlp_score,
    final_score,
    risk_level,
    predicted_scam_type,
    explanation_flags,
    highlighted_keywords,
  };
}

export function computePairedNGain(
  assessments: AssessmentSummary[],
  susList: SusSubmission[]
): PairedNGainRecord[] {
  const grouped = new Map<
    string,
    {
      respondentCode: string;
      respondentName: string;
      partnerGroup: string;
      pre?: AssessmentSummary;
      post?: AssessmentSummary;
    }
  >();

  assessments.forEach((item) => {
    const key =
      item.respondentCode && item.respondentCode !== 'RSP-000'
        ? item.respondentCode.trim().toUpperCase()
        : item.respondentName.trim().toLowerCase();

    const existing = grouped.get(key) || {
      respondentCode: item.respondentCode || 'RSP-000',
      respondentName: item.respondentName,
      partnerGroup: item.partnerGroup,
    };

    if (item.phase === 'pre_test' && !existing.pre) {
      existing.pre = item;
    }
    if (item.phase === 'post_test' && !existing.post) {
      existing.post = item;
    }
    grouped.set(key, existing);
  });

  const pairedRecords: PairedNGainRecord[] = [];

  grouped.forEach((entry) => {
    if (entry.pre && entry.post) {
      const preScore = entry.pre.scorePercentage;
      const postScore = entry.post.scorePercentage;
      const gainDelta = Number((postScore - preScore).toFixed(1));
      const denominator = 100 - preScore;
      const rawNGain = denominator > 0 ? (postScore - preScore) / denominator : postScore >= 100 ? 1 : 0;
      const nGain = Number(Math.max(-1, Math.min(1, rawNGain)).toFixed(2));

      let nGainCategory: PairedNGainRecord['nGainCategory'] = 'Rendah';
      if (nGain >= 0.7) nGainCategory = 'Tinggi';
      else if (nGain >= 0.3) nGainCategory = 'Sedang';

      const preResponseSec = entry.pre.avgResponseSec || 0;
      const postResponseSec = entry.post.avgResponseSec || 0;
      const timeDeltaSec = Number((postResponseSec - preResponseSec).toFixed(1));

      const matchedSus = susList.find(
        (s) =>
          (s.respondentCode &&
            s.respondentCode !== 'RSP-000' &&
            s.respondentCode.toUpperCase() === entry.respondentCode.toUpperCase()) ||
          s.respondentName.trim().toLowerCase() === entry.respondentName.trim().toLowerCase()
      );

      pairedRecords.push({
        respondentCode: entry.respondentCode,
        respondentName: entry.respondentName,
        partnerGroup: entry.partnerGroup,
        preScore,
        postScore,
        gainDelta,
        nGain,
        nGainCategory,
        preResponseSec,
        postResponseSec,
        timeDeltaSec,
        susScore: matchedSus ? matchedSus.susScore : null,
      });
    }
  });

  return pairedRecords;
}

export function computeSusReliability(susList: SusSubmission[]): SusReliabilityResult {
  const validSubs = susList.filter((s) => Array.isArray(s.answers) && s.answers.length === 10);
  const n = validSubs.length;
  const k = 10;

  const itemMeans = Array.from({ length: k }, (_, i) => {
    if (n === 0) {
      return { itemLabel: `P${i + 1}`, rawMean: 0, adjustedScore: 0 };
    }
    const rawSum = validSubs.reduce((acc, s) => acc + (s.answers[i] || 0), 0);
    const rawMean = Number((rawSum / n).toFixed(2));
    const adjusted = i % 2 === 0 ? rawMean - 1 : 5 - rawMean;
    return {
      itemLabel: `P${i + 1}`,
      rawMean,
      adjustedScore: Number(adjusted.toFixed(2)),
    };
  });

  if (n < 2) {
    return {
      nRespondents: n,
      cronbachAlpha: 0,
      reliabilityLabel: 'Minimal 2 responden untuk Cronbach Alpha',
      itemMeans,
    };
  }

  // Hitung skor kontribusi per butir (0..4) untuk setiap responden agar arah skala seragam
  const matrix = validSubs.map((s) =>
    s.answers.map((val, idx) => (idx % 2 === 0 ? val - 1 : 5 - val))
  );

  const itemVariances = Array.from({ length: k }, (_, j) => {
    const col = matrix.map((row) => row[j]);
    const mean = col.reduce((a, b) => a + b, 0) / n;
    return col.reduce((a, v) => a + Math.pow(v - mean, 2), 0) / (n - 1);
  });

  const sumItemVar = itemVariances.reduce((a, b) => a + b, 0);
  const totalScores = matrix.map((row) => row.reduce((a, b) => a + b, 0));
  const meanTotal = totalScores.reduce((a, b) => a + b, 0) / n;
  const totalVar = totalScores.reduce((a, v) => a + Math.pow(v - meanTotal, 2), 0) / (n - 1);

  let alpha = 0;
  if (totalVar > 0) {
    alpha = (k / (k - 1)) * (1 - sumItemVar / totalVar);
  }
  const clampedAlpha = Number(Math.max(-1, Math.min(1, alpha)).toFixed(3));

  let reliabilityLabel = 'Kurang Reliabel (α < 0,60)';
  if (clampedAlpha >= 0.8) reliabilityLabel = 'Sangat Reliabel / Baik (α ≥ 0,80)';
  else if (clampedAlpha >= 0.7) reliabilityLabel = 'Reliabel / Diterima (α ≥ 0,70)';
  else if (clampedAlpha >= 0.6) reliabilityLabel = 'Cukup Reliabel (α ≥ 0,60)';

  return {
    nRespondents: n,
    cronbachAlpha: clampedAlpha,
    reliabilityLabel,
    itemMeans,
  };
}

function logGamma(z: number): number {
  const coef = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    ser += coef[j] / ++y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const MAXIT = 100;
  const EPS = 3e-7;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betacf(a, b, x)) / a;
  }
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function studentTTwoTailedPValue(tStat: number, df: number): number {
  if (df <= 0 || !Number.isFinite(tStat)) return 1;
  const absT = Math.abs(tStat);
  if (absT === 0) return 1;
  const x = df / (df + absT * absT);
  return Math.min(1, Math.max(0, regularizedIncompleteBeta(df / 2, 0.5, x)));
}

function erf(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

function normalTwoTailedPValue(z: number): number {
  const absZ = Math.abs(z);
  return Math.min(1, Math.max(0, 1 - erf(absZ / Math.SQRT2)));
}

export function computeStatisticalSignificance(
  paired: PairedNGainRecord[]
): StatisticalTestResult {
  const n = paired.length;
  if (n < 2) {
    return {
      nPairs: n,
      meanDiff: n === 1 ? paired[0].gainDelta : 0,
      sdDiff: 0,
      tStatistic: 0,
      df: Math.max(0, n - 1),
      tPValue: 1,
      wilcoxonWPlus: 0,
      wilcoxonZ: 0,
      wilcoxonPValue: 1,
      isSignificant: false,
      interpretation: 'Minimal dibutuhkan 2 pasang data responden untuk menghitung uji signifikansi.',
    };
  }

  const diffs = paired.map((p) => p.postScore - p.preScore);
  const meanDiff = diffs.reduce((acc, d) => acc + d, 0) / n;
  const variance = diffs.reduce((acc, d) => acc + Math.pow(d - meanDiff, 2), 0) / (n - 1);
  const sdDiff = Math.sqrt(variance);
  const se = sdDiff / Math.sqrt(n);

  let tStat = 0;
  let tP = 1;
  if (se > 0) {
    tStat = meanDiff / se;
    tP = studentTTwoTailedPValue(tStat, n - 1);
  } else if (meanDiff !== 0) {
    tStat = meanDiff > 0 ? 99.99 : -99.99;
    tP = 0.0001;
  }

  const nonZero = diffs
    .filter((d) => d !== 0)
    .map((d) => ({ diff: d, abs: Math.abs(d), rank: 0 }))
    .sort((a, b) => a.abs - b.abs);

  const nr = nonZero.length;
  let wPlus = 0;
  let wMinus = 0;
  let wilcoxonZ = 0;
  let wilcoxonP = 1;

  if (nr > 0) {
    let i = 0;
    let tieCorrection = 0;
    while (i < nr) {
      let j = i;
      while (j + 1 < nr && nonZero[j + 1].abs === nonZero[i].abs) {
        j++;
      }
      const avgRank = (i + 1 + (j + 1)) / 2;
      const tieCount = j - i + 1;
      tieCorrection += tieCount * (tieCount * tieCount - 1);
      for (let k = i; k <= j; k++) {
        nonZero[k].rank = avgRank;
      }
      i = j + 1;
    }

    nonZero.forEach((item) => {
      if (item.diff > 0) wPlus += item.rank;
      else wMinus += item.rank;
    });

    const meanW = (nr * (nr + 1)) / 4;
    const varW = (nr * (nr + 1) * (2 * nr + 1) - tieCorrection / 2) / 24;
    if (varW > 0) {
      const sdW = Math.sqrt(varW);
      wilcoxonZ = (wPlus - meanW) / sdW;
      wilcoxonP = normalTwoTailedPValue(wilcoxonZ);
    }
  }

  const isSignificant = tP < 0.05 || wilcoxonP < 0.05;
  const interpretation = isSignificant
    ? 'Signifikan secara statistik (p < 0,05): Intervensi edukasi dan simulasi terbukti meningkatkan kemampuan deteksi phishing secara bermakna.'
    : 'Belum signifikan pada taraf α = 0,05 (tambahkan lebih banyak sampel responden uji coba).';

  return {
    nPairs: n,
    meanDiff: Number(meanDiff.toFixed(2)),
    sdDiff: Number(sdDiff.toFixed(2)),
    tStatistic: Number(tStat.toFixed(3)),
    df: n - 1,
    tPValue: Number(tP.toFixed(4)),
    wilcoxonWPlus: Number(wPlus.toFixed(1)),
    wilcoxonZ: Number(wilcoxonZ.toFixed(3)),
    wilcoxonPValue: Number(wilcoxonP.toFixed(4)),
    isSignificant,
    interpretation,
  };
}

export const PRE_TEST_SCENARIOS: SimulationScenario[] = [
  {
    id: 101,
    channel: 'whatsapp',
    sender_display: 'Kurir Ekspedisi J&E',
    sender_identifier: '+62 851-7920-4412',
    timestamp: '09:14',
    message_body:
      'Halo kak, paket atas nama kakak gagal dikirim karena alamat kurang jelas. Silakan cek foto resi dan detail kurir di berkas berikut: Lihat_Foto_Resi_Paket.apk',
    is_phishing: true,
    scam_category: 'Malware Berkedok Kurir Paket (.APK)',
    red_flags: [
      'Ekspedisi resmi tidak pernah mengirimkan bukti resi dalam bentuk file aplikasi (.apk).',
      'Menggunakan nomor ponsel pribadi (+62 851...), bukan akun WhatsApp Business terverifikasi.',
      'Menginstal file .apk di luar Play Store memberi akses penuh ke SMS/OTP perbankan Anda.',
    ],
  },
  {
    id: 102,
    channel: 'sms',
    sender_display: 'INFO-BANK',
    sender_identifier: 'SMS Gateway',
    timestamp: '10:02',
    message_body:
      'Nasabah Yth, rekening Anda terdeteksi transaksi mencurigakan dan akan DIBLOKIR sementara dalam 2 jam. Segera batalkan pemblokiran melalui tautan resmi: http://bcaa-verifikasi-akun.xyz/login',
    embedded_url: 'http://bcaa-verifikasi-akun.xyz/login',
    is_phishing: true,
    scam_category: 'Phishing Perbankan & Typosquatting',
    red_flags: [
      'Domain palsu (bcaa-verifikasi-akun.xyz) meniru nama bank dengan huruf ganda dan ekstensi .xyz.',
      'Menggunakan protokol HTTP biasa tanpa enkripsi SSL.',
      'Menciptakan kepanikan palsu (ancaman blokir 2 jam) agar korban terburu-buru mengisi PIN/Password.',
    ],
  },
  {
    id: 103,
    channel: 'whatsapp',
    sender_display: 'Akademik Kampus',
    sender_identifier: 'Official Verified',
    timestamp: '11:30',
    message_body:
      'Pengingat: Pengisian Kartu Rencana Studi (KRS) Semester Genap ditutup besok pukul 23.59 WIB. Silakan lakukan validasi bersama dosen pembimbing akademik melalui portal SIAKAD kampus.',
    is_phishing: false,
    scam_category: 'Pengumuman Akademik Valid',
    red_flags: [
      'Tidak menyertakan tautan eksternal mencurigakan atau permintaan instalasi file.',
      'Tidak meminta data sensitif seperti kata sandi, kode OTP, atau PIN.',
      'Mengarahkan pengguna mengakses portal resmi secara mandiri.',
    ],
  },
  {
    id: 104,
    channel: 'email',
    sender_display: 'Tim Keamanan Akun',
    sender_identifier: 'security-alert@pay-update-id.top',
    timestamp: '13:45',
    message_body:
      'Selamat! Akun dompet digital Anda terpilih mendapatkan saldo cashback Rp1.500.000. Klaim hadiah sebelum hangus hari ini dengan memasukkan kode OTP yang dikirim ke nomor HP Anda di https://bit.ly/klaim-saldo-2026',
    embedded_url: 'https://bit.ly/klaim-saldo-2026',
    is_phishing: true,
    scam_category: 'Social Engineering Hadiah & Pencurian OTP',
    red_flags: [
      'Alamat pengirim menggunakan domain tidak resmi (pay-update-id.top).',
      'Meminta kode OTP secara eksplisit—pihak resmi tidak pernah meminta kode OTP untuk klaim hadiah.',
      'Menggunakan pemendek tautan (bit.ly) untuk menyamarkan alamat situs phising.',
    ],
  },
  {
    id: 105,
    channel: 'whatsapp',
    sender_display: 'Rekan Kerja - Dimas',
    sender_identifier: '+62 812-8831-0091',
    timestamp: '15:10',
    message_body:
      'San, tolong cek draf jadwal rapat koordinasi minggu depan di Google Docs yang kemarin kita bahas ya. Kalau ada revisi kabari sebelum jam 4 sore.',
    is_phishing: false,
    scam_category: 'Komunikasi Normal',
    red_flags: [
      'Konteks percakapan wajar dan merujuk pada aktivitas spesifik sebelumnya.',
      'Tidak ada tautan jebakan maupun permintaan kredensial akun.',
    ],
  },
];

export const POST_TEST_SCENARIOS: SimulationScenario[] = [
  {
    id: 201,
    channel: 'whatsapp',
    sender_display: 'Nomor Tidak Dikenal',
    sender_identifier: '+62 878-4410-9921',
    timestamp: '08:45',
    message_body:
      'Assalamualaikum, tanpa mengurangi rasa hormat kami mengundang Bapak/Ibu menghadiri acara walimatul ursy kami. Untuk lokasi dan kartu undangan silakan buka aplikasi berikut: Undangan_Pernikahan_Digital.apk',
    is_phishing: true,
    scam_category: 'Malware Berkedok Undangan Digital (.APK)',
    red_flags: [
      'Undangan digital resmi berbentuk halaman web atau gambar/PDF, bukan file instalasi Android (.apk).',
      'Pengirim tidak menyebutkan nama mempelai secara jelas (pola pesan massal otomatis).',
      'File .apk berbahaya dapat mencuri notifikasi SMS perbankan dan mengambil alih akun WhatsApp.',
    ],
  },
  {
    id: 202,
    channel: 'sms',
    sender_display: 'LAYANAN-BRI',
    sender_identifier: 'SMS Notifikasi',
    timestamp: '10:20',
    message_body:
      'INFO RESMI: Mulai hari ini skema biaya transaksi antarbank berubah menjadi Rp150.000/bulan otomatis terpotong. Jika tidak setuju silakan isi formulir pembatalan di http://brii-layanan-nasabah.xyz/batal',
    embedded_url: 'http://brii-layanan-nasabah.xyz/batal',
    is_phishing: true,
    scam_category: 'Phishing Perubahan Tarif Bank',
    red_flags: [
      'Domain tujuan (brii-layanan-nasabah.xyz) menggunakan huruf ganda "brii" dan ekstensi .xyz bukan domain resmi bank (.co.id).',
      'Menggunakan protokol HTTP tidak terenkripsi.',
      'Memancing rasa takut akan pemotongan saldo otomatis Rp150.000/bulan agar korban mengisi data kartu/PIN.',
    ],
  },
  {
    id: 203,
    channel: 'email',
    sender_display: 'Helpdesk TI Universitas',
    sender_identifier: 'helpdesk-ti@kampus.ac.id',
    timestamp: '11:15',
    message_body:
      'Pemberitahuan Pemeliharaan Sistem: Layanan portal e-learning akan menjalani pemeliharaan rutin malam ini pukul 23.00 hingga 01.00 WIB. Tidak ada tindakan yang perlu Anda lakukan dan sistem akan kembali normal otomatis.',
    is_phishing: false,
    scam_category: 'Notifikasi Sistem Resmi',
    red_flags: [
      'Alamat email pengirim menggunakan domain akademik resmi (.ac.id).',
      'Bersifat informatif tanpa tautan login eksternal maupun permintaan kata sandi.',
      'Tidak mengandung ancaman pemblokiran akun atau batas waktu mendesak.',
    ],
  },
  {
    id: 204,
    channel: 'whatsapp',
    sender_display: 'Info Bantuan Sosial 2026',
    sender_identifier: '+62 831-9022-7740',
    timestamp: '14:05',
    message_body:
      'Selamat! NIK Anda terdaftar sebagai penerima Bansos PKH & BLT tahap akhir senilai Rp900.000. Segera validasi foto KTP dan kode verifikasi SMS Anda sebelum pukul 17.00 di https://tinyurl.com/cek-bansos-2026',
    embedded_url: 'https://tinyurl.com/cek-bansos-2026',
    is_phishing: true,
    scam_category: 'Rekayasa Sosial Bansos & Pencurian Identitas',
    red_flags: [
      'Program bantuan pemerintah tidak pernah disalurkan melalui pesan WhatsApp pribadi dengan pemendek tautan (tinyurl.com).',
      'Meminta kode verifikasi SMS (OTP) dan foto KTP yang dapat disalahgunakan untuk pinjaman online ilegal.',
      'Mencantumkan batas waktu sempit (sebelum pukul 17.00) untuk menekan korban agar tidak mengecek kebenaran informasi.',
    ],
  },
  {
    id: 205,
    channel: 'whatsapp',
    sender_display: 'Toko Buku Literasi',
    sender_identifier: '+62 813-5520-1184',
    timestamp: '16:12',
    message_body:
      'Halo kak, pesanan buku referensi pemrograman sudah kami serahkan ke kurir reguler dengan nomor resi JP88291029. Kakak bisa lacak status pengirimannya langsung lewat aplikasi belanja tempat kakak memesan ya. Terima kasih.',
    is_phishing: false,
    scam_category: 'Konfirmasi Pesanan Wajar',
    red_flags: [
      'Hanya memberikan nomor resi dalam bentuk teks biasa tanpa melampirkan file .apk.',
      'Mengarahkan pelanggan mengecek status langsung di aplikasi resmi tempat bertransaksi.',
      'Tidak meminta pembayaran tambahan maupun data pribadi.',
    ],
  },
];

export const SIMULATION_SCENARIOS: SimulationScenario[] = [
  ...PRE_TEST_SCENARIOS,
  ...POST_TEST_SCENARIOS,
];
