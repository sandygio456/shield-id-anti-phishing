import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ModelEvaluationReport,
  PairedNGainRecord,
  PhishingReport,
  ScanLogEntry,
  StatisticalTestResult,
  SusReliabilityResult,
} from '@/types/phishing';

export interface ReportExportPayload {
  pairedRecords: PairedNGainRecord[];
  stats: StatisticalTestResult;
  susReliability: SusReliabilityResult;
  avgPre: number;
  avgPost: number;
  avgNGain: number;
  avgPreTimeSec: number;
  avgPostTimeSec: number;
  avgSus: number;
  susCount: number;
  modelMetrics: ModelEvaluationReport;
  reports: PhishingReport[];
  scanLogs: ScanLogEntry[];
  exportedBy: string;
}

function getDateStamp(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getFormattedTimestamp(): string {
  return new Date().toLocaleString('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
}

export function exportNeatCsvReport(payload: ReportExportPayload): void {
  const {
    pairedRecords,
    stats,
    susReliability,
    avgPre,
    avgPost,
    avgNGain,
    avgPreTimeSec,
    avgPostTimeSec,
    avgSus,
    susCount,
    modelMetrics,
    exportedBy,
  } = payload;

  const sep = ';';
  const lines: string[] = [
    'sep=;',
    `"LAPORAN REKAPITULASI EVALUASI LITERASI KEAMANAN SIBER & DETEKSI PHISHING (SHIELD.ID v7)"`,
    `"Tanggal Unduh"${sep}"${getFormattedTimestamp()}"`,
    `"Diunduh Oleh"${sep}"${exportedBy}"`,
    `"Total Responden Berpasangan"${sep}"${pairedRecords.length} Responden"`,
    `"Rata-rata Pre-Test (Set A)"${sep}"${avgPre}% (Waktu: ${avgPreTimeSec} dtk)"`,
    `"Rata-rata Post-Test (Set B)"${sep}"${avgPost}% (Waktu: ${avgPostTimeSec} dtk)"`,
    `"Rata-rata Normalized Gain (N-Gain)"${sep}"${avgNGain}"`,
    `"Paired t-Test (t / df / p-value)"${sep}"t = ${stats.tStatistic} | df = ${stats.df} | p = ${stats.tPValue}"`,
    `"Wilcoxon Signed-Rank (W+ / z / p-value)"${sep}"W+ = ${stats.wilcoxonWPlus} | z = ${stats.wilcoxonZ} | p = ${stats.wilcoxonPValue}"`,
    `"Rata-rata Skor SUS & Reliabilitas"${sep}"${avgSus} (${susCount} resp.) | Cronbach Alpha = ${susReliability.cronbachAlpha}"`,
    '',
    [
      'No',
      'Kode Responden',
      'Nama Responden',
      'Kelompok Mitra',
      'Pre-Test (%)',
      'Post-Test (%)',
      'Selisih (%)',
      'Skor N-Gain',
      'Kategori N-Gain',
      'Waktu Pre (dtk)',
      'Waktu Post (dtk)',
      'Skor SUS',
    ]
      .map((h) => `"${h}"`)
      .join(sep),
  ];

  pairedRecords.forEach((row, index) => {
    const deltaStr = row.gainDelta >= 0 ? `+${row.gainDelta}` : `${row.gainDelta}`;
    lines.push(
      [
        index + 1,
        `"${row.respondentCode}"`,
        `"${row.respondentName.replace(/"/g, '""')}"`,
        `"${row.partnerGroup.replace(/"/g, '""')}"`,
        String(row.preScore).replace('.', ','),
        String(row.postScore).replace('.', ','),
        deltaStr.replace('.', ','),
        String(row.nGain).replace('.', ','),
        `"${row.nGainCategory}"`,
        String(row.preResponseSec).replace('.', ','),
        String(row.postResponseSec).replace('.', ','),
        row.susScore !== null ? String(row.susScore).replace('.', ',') : '"-"',
      ].join(sep)
    );
  });

  const avgDelta = Number((avgPost - avgPre).toFixed(1));
  const avgDeltaStr = avgDelta >= 0 ? `+${avgDelta}` : `${avgDelta}`;
  const avgCat = avgNGain >= 0.7 ? 'Tinggi' : avgNGain >= 0.3 ? 'Sedang' : 'Rendah';

  lines.push(
    [
      '""',
      '"RATA-RATA"',
      `"Total ${pairedRecords.length} Responden Berpasangan"`,
      '"Semua Kelompok Mitra"',
      String(avgPre).replace('.', ','),
      String(avgPost).replace('.', ','),
      avgDeltaStr.replace('.', ','),
      String(avgNGain).replace('.', ','),
      `"${avgCat}"`,
      String(avgPreTimeSec).replace('.', ','),
      String(avgPostTimeSec).replace('.', ','),
      String(avgSus).replace('.', ','),
    ].join(sep)
  );

  lines.push('');
  lines.push('"RINGKASAN EVALUASI ALGORITMA DETEKSI (DATA BAB IV)"');
  lines.push(
    [
      '"Pendekatan Deteksi"',
      '"Accuracy (%)"',
      '"Precision (%)"',
      '"Recall (%)"',
      '"F1-Score (%)"',
      '"TN"',
      '"FP"',
      '"FN"',
      '"TP"',
    ].join(sep)
  );

  const m = modelMetrics.models;
  const modelRows = [
    ['Keyword-Only Baseline', m.keyword_baseline],
    ['NLP-Only (TF-IDF + LogReg)', m.nlp_only],
    ['Hybrid SHIELD.ID (Heuristik + NLP)', m.hybrid_engine],
  ] as const;

  modelRows.forEach(([label, st]) => {
    lines.push(
      [
        `"${label}"`,
        String(st.accuracy).replace('.', ','),
        String(st.precision).replace('.', ','),
        String(st.recall).replace('.', ','),
        String(st.f1_score).replace('.', ','),
        st.confusion_matrix.tn,
        st.confusion_matrix.fp,
        st.confusion_matrix.fn,
        st.confusion_matrix.tp,
      ].join(sep)
    );
  });

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `Rekap-Evaluasi-SHIELD-ID-${getDateStamp()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportNeatPdfReport(payload: ReportExportPayload): void {
  const {
    pairedRecords,
    stats,
    susReliability,
    avgPre,
    avgPost,
    avgNGain,
    avgPreTimeSec,
    avgPostTimeSec,
    avgSus,
    susCount,
    modelMetrics,
    scanLogs,
    exportedBy,
  } = payload;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;

  // 1. HEADER BANNER
  doc.setFillColor(23, 23, 23);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setFillColor(199, 244, 100);
  doc.roundedRect(marginX, 7, 25, 7, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(23, 23, 23);
  doc.text('SHIELD.ID v7', marginX + 12.5, 11.7, { align: 'center' });

  doc.setTextColor(244, 242, 237);
  doc.setFontSize(13.5);
  doc.text('LAPORAN REKAPITULASI EVALUASI LITERASI & DETEKSI PHISHING', marginX, 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(210, 210, 210);
  doc.text(
    `Dicetak pada: ${getFormattedTimestamp()}  |  Oleh: ${exportedBy}`,
    marginX,
    27.5
  );

  // 2. KARTU RINGKASAN KPI
  const cardTop = 39;
  const cardGap = 3.5;
  const cardWidth = (pageWidth - marginX * 2 - cardGap * 3) / 4;
  const cardHeight = 22;

  const avgDelta = Number((avgPost - avgPre).toFixed(1));
  const nGainLabel =
    avgNGain >= 0.7 ? 'Kategori Tinggi' : avgNGain >= 0.3 ? 'Kategori Sedang' : 'Kategori Rendah';
  const hybrid = modelMetrics.models.hybrid_engine;

  const kpiCards = [
    {
      title: 'PRE-TEST → POST-TEST',
      value: `${avgPre}% → ${avgPost}%`,
      sub: `Waktu: ${avgPreTimeSec}s → ${avgPostTimeSec}s`,
    },
    {
      title: 'N-GAIN & SIGNIFIKANSI',
      value: `${avgNGain} (p=${stats.tPValue})`,
      sub: `${nGainLabel} | t=${stats.tStatistic}`,
    },
    {
      title: 'SKOR SUS & CRONBACH α',
      value: `${avgSus} (α=${susReliability.cronbachAlpha})`,
      sub: `${avgSus >= 68 ? 'Acceptable' : 'Margin'} (${susCount} resp.)`,
    },
    {
      title: 'AKURASI HYBRID NLP',
      value: `${hybrid.accuracy}%`,
      sub: `Recall ${hybrid.recall}% | F1 ${hybrid.f1_score}%`,
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = marginX + idx * (cardWidth + cardGap);
    doc.setFillColor(248, 247, 244);
    doc.setDrawColor(23, 23, 23);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, cardTop, cardWidth, cardHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(105, 105, 105);
    doc.text(card.title, x + 3, cardTop + 5.5);

    doc.setFontSize(10.2);
    doc.setTextColor(23, 23, 23);
    doc.text(card.value, x + 3, cardTop + 12.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(65, 65, 65);
    doc.text(card.sub, x + 3, cardTop + 18.2);
  });

  // 3. TABEL 1: REKAP BERPASANGAN, N-GAIN & WAKTU RESPONS
  let currentY = cardTop + cardHeight + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(23, 23, 23);
  doc.text(
    '1. Rekapitulasi Evaluasi Berpasangan (Skor Literasi, Waktu Respons, N-Gain & SUS)',
    marginX,
    currentY
  );

  const table1Body = pairedRecords.map((r, i) => [
    String(i + 1),
    r.respondentCode,
    r.respondentName,
    `${r.preScore}%`,
    `${r.postScore}%`,
    r.gainDelta >= 0 ? `+${r.gainDelta}%` : `${r.gainDelta}%`,
    `${r.nGain} (${r.nGainCategory})`,
    `${r.preResponseSec}s→${r.postResponseSec}s`,
    r.susScore !== null ? `${r.susScore}` : '-',
  ]);

  const avgCatShort = avgNGain >= 0.7 ? 'Tinggi' : avgNGain >= 0.3 ? 'Sedang' : 'Rendah';

  autoTable(doc, {
    startY: currentY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [
      [
        'No',
        'Kode',
        'Nama Responden',
        'Pre-Test',
        'Post-Test',
        'Selisih',
        'Skor N-Gain',
        'Waktu (Pre→Post)',
        'SUS',
      ],
    ],
    body: table1Body,
    foot: [
      [
        '',
        'RATA-RATA',
        `${pairedRecords.length} Responden Berpasangan`,
        `${avgPre}%`,
        `${avgPost}%`,
        avgDelta >= 0 ? `+${avgDelta}%` : `${avgDelta}%`,
        `${avgNGain} (${avgCatShort})`,
        `${avgPreTimeSec}s→${avgPostTimeSec}s`,
        `${avgSus}`,
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.1,
      textColor: [23, 23, 23],
      lineColor: [210, 210, 210],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [23, 23, 23],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [199, 244, 100],
      textColor: [23, 23, 23],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [250, 249, 246],
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'center', fontStyle: 'bold', cellWidth: 17 },
      2: { cellWidth: 42 },
      3: { halign: 'center', cellWidth: 16 },
      4: { halign: 'center', fontStyle: 'bold', cellWidth: 17 },
      5: { halign: 'center', cellWidth: 15 },
      6: { halign: 'center', fontStyle: 'bold', cellWidth: 25 },
      7: { halign: 'center', cellWidth: 28 },
      8: { halign: 'center', fontStyle: 'bold', cellWidth: 14 },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  currentY = (doc as any).lastAutoTable.finalY + 8;

  // 4. TABEL 2: HASIL UJI SIGNIFIKANSI & RELIABILITAS CRONBACH ALPHA
  if (currentY > pageHeight - 55) {
    doc.addPage();
    currentY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(23, 23, 23);
  doc.text('2. Uji Signifikansi Statistik & Reliabilitas Instrumen Kuesioner SUS', marginX, currentY);

  autoTable(doc, {
    startY: currentY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['Instrumen / Metode Uji', 'Sampel', 'Parameter Statistik', 'Nilai Uji / p-value', 'Interpretasi']],
    body: [
      [
        'Paired Sample t-Test (Parametrik)',
        `N = ${stats.nPairs} (df = ${stats.df})`,
        `t = ${stats.tStatistic} (SD = ${stats.sdDiff})`,
        `p = ${stats.tPValue}`,
        stats.tPValue < 0.05 ? 'Signifikan (p < 0,05)' : 'Belum Signifikan (p ≥ 0,05)',
      ],
      [
        'Wilcoxon Signed-Rank (Non-Parametrik)',
        `N = ${stats.nPairs}`,
        `W+ = ${stats.wilcoxonWPlus} | z = ${stats.wilcoxonZ}`,
        `p = ${stats.wilcoxonPValue}`,
        stats.wilcoxonPValue < 0.05 ? 'Signifikan (p < 0,05)' : 'Belum Signifikan (p ≥ 0,05)',
      ],
      [
        'Reliabilitas Kuesioner SUS (10 Butir)',
        `N = ${susReliability.nRespondents}`,
        `Skor Rata-rata SUS = ${avgSus}`,
        `α = ${susReliability.cronbachAlpha}`,
        susReliability.reliabilityLabel,
      ],
    ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [23, 23, 23],
      lineColor: [210, 210, 210],
      lineWidth: 0.2,
      halign: 'center',
    },
    headStyles: {
      fillColor: [23, 23, 23],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 55 },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  currentY = (doc as any).lastAutoTable.finalY + 8;

  // 5. TABEL 3: EVALUASI ALGORITMA DETEKSI & CONFUSION MATRIX (BAB IV)
  if (currentY > pageHeight - 60) {
    doc.addPage();
    currentY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(23, 23, 23);
  doc.text(
    `3. Evaluasi Performa Algoritma Deteksi & Confusion Matrix (N=${modelMetrics.dataset_summary.total_samples} Sampel Korpus)`,
    marginX,
    currentY
  );

  const m = modelMetrics.models;
  const table3Body = [
    [
      'Keyword-Only Baseline',
      `${m.keyword_baseline.accuracy}%`,
      `${m.keyword_baseline.precision}%`,
      `${m.keyword_baseline.recall}%`,
      `${m.keyword_baseline.f1_score}%`,
      String(m.keyword_baseline.confusion_matrix.tn),
      String(m.keyword_baseline.confusion_matrix.fp),
      String(m.keyword_baseline.confusion_matrix.fn),
      String(m.keyword_baseline.confusion_matrix.tp),
    ],
    [
      'NLP-Only (TF-IDF + Logistic Regression)',
      `${m.nlp_only.accuracy}%`,
      `${m.nlp_only.precision}%`,
      `${m.nlp_only.recall}%`,
      `${m.nlp_only.f1_score}%`,
      String(m.nlp_only.confusion_matrix.tn),
      String(m.nlp_only.confusion_matrix.fp),
      String(m.nlp_only.confusion_matrix.fn),
      String(m.nlp_only.confusion_matrix.tp),
    ],
    [
      'Hybrid SHIELD.ID (Heuristik + NLP)',
      `${m.hybrid_engine.accuracy}%`,
      `${m.hybrid_engine.precision}%`,
      `${m.hybrid_engine.recall}%`,
      `${m.hybrid_engine.f1_score}%`,
      String(m.hybrid_engine.confusion_matrix.tn),
      String(m.hybrid_engine.confusion_matrix.fp),
      String(m.hybrid_engine.confusion_matrix.fn),
      String(m.hybrid_engine.confusion_matrix.tp),
    ],
  ];

  autoTable(doc, {
    startY: currentY + 2.5,
    margin: { left: marginX, right: marginX },
    head: [['Pendekatan Deteksi', 'Accuracy', 'Precision', 'Recall', 'F1-Score', 'TN', 'FP', 'FN', 'TP']],
    body: table3Body,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.2,
      textColor: [23, 23, 23],
      lineColor: [210, 210, 210],
      lineWidth: 0.2,
      halign: 'center',
    },
    headStyles: {
      fillColor: [23, 23, 23],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 66 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 2) {
        data.cell.styles.fillColor = [234, 249, 200];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  currentY = (doc as any).lastAutoTable.finalY + 8;

  // 6. TABEL 4: LOG PEMINDAIAN TERAKHIR
  if (scanLogs.length > 0) {
    if (currentY > pageHeight - 55) {
      doc.addPage();
      currentY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(23, 23, 23);
    doc.text('4. Telemetri Log Pemindaian Terakhir (Teks, OCR & QR Code)', marginX, currentY);

    const logRows = scanLogs.slice(0, 8).map((s, idx) => [
      String(idx + 1),
      s.inputSource.toUpperCase(),
      s.inputText.length > 78 ? `${s.inputText.slice(0, 75)}...` : s.inputText,
      `${s.finalScore}%`,
      s.riskLevel.toUpperCase(),
    ]);

    autoTable(doc, {
      startY: currentY + 2.5,
      margin: { left: marginX, right: marginX },
      head: [['No', 'Sumber', 'Cuplikan Konten Dipindai', 'Skor Risiko', 'Status']],
      body: logRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.4,
        cellPadding: 2.1,
        textColor: [23, 23, 23],
        lineColor: [210, 210, 210],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [23, 23, 23],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: { halign: 'center', cellWidth: 9 },
        1: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
        2: { cellWidth: 105 },
        3: { halign: 'center', fontStyle: 'bold', cellWidth: 22 },
        4: { halign: 'center', fontStyle: 'bold', cellWidth: 24 },
      },
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(210, 210, 210);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(115, 115, 115);
    doc.text(
      'SHIELD.ID v7 — Platform Deteksi Phishing & Literasi Keamanan Siber (Dokumen Hasil Evaluasi Sistem)',
      marginX,
      pageHeight - 7.5
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, {
      align: 'right',
    });
  }

  doc.save(`Laporan-Evaluasi-SHIELD-ID-${getDateStamp()}.pdf`);
}
