'use client';

import { useState, useRef } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Search,
  Link2,
  Sparkles,
  RotateCcw,
  ImagePlus,
  ScanText,
  X,
  QrCode,
} from 'lucide-react';
import { ScanResult } from '@/types/phishing';
import { runClientFallbackScan } from '@/lib/fallbackEngine';

const SAMPLE_MESSAGES = [
  {
    label: 'Modus Undangan APK',
    text: 'Kami mengundang Bapak/Ibu untuk hadir di acara pernikahan kami. Silakan buka detail lokasi dan kartu undangan digital di sini: Undangan_Pernikahan_Resmi.pdf.apk',
  },
  {
    label: 'Modus Blokir Bank',
    text: 'INFO PENTING: Tarif transaksi rekening Anda akan diubah menjadi Rp150.000/bulan. Jika tidak setuju segera batalkan di http://brii-layanan-nasabah.xyz sebelum terpotong otomatis.',
  },
  {
    label: 'Pesan Aman',
    text: 'Halo, berikut ringkasan catatan rapat evaluasi program kerja bulan ini. Silakan ditinjau sebelum kita bahas bersama besok pagi.',
  },
];

async function decodeQrFromImageFile(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = async () => {
      try {
        const canvas = document.createElement('canvas');
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const jsQR = (await import('jsqr')).default;
        const qr = jsQR(imageData.data, imageData.width, imageData.height);
        URL.revokeObjectURL(url);
        resolve(qr?.data ? qr.data.trim() : null);
      } catch {
        URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export default function ScannerPage() {
  const [inputText, setInputText] = useState('');
  const [result, setResult] = useState<ScanResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [ocrStatus, setOcrStatus] = useState<string>('');
  const [detectedQrPayload, setDetectedQrPayload] = useState<string | null>(null);
  const [isOcrRunning, setIsOcrRunning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const analyzeText = async (
    textToAnalyze: string,
    source: 'text' | 'ocr' | 'qr_code' = 'text'
  ) => {
    if (!textToAnalyze.trim()) return;
    setIsScanning(true);

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL;
      if (apiUrl) {
        const res = await fetch(`${apiUrl}/api/scan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: textToAnalyze, source }),
        });
        if (res.ok) {
          const data: ScanResult = await res.json();
          setResult(data);
          setIsScanning(false);
          return;
        }
      }
      await new Promise((r) => setTimeout(r, 250));
      setResult(runClientFallbackScan(textToAnalyze));
    } catch {
      setResult(runClientFallbackScan(textToAnalyze));
    } finally {
      setIsScanning(false);
    }
  };

  const processScreenshotFile = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setResult(null);
    setDetectedQrPayload(null);
    setIsOcrRunning(true);
    setOcrStatus('Memindai kode QR (Quishing) & membaca teks gambar (OCR)...');

    try {
      // 1. Cek apakah gambar mengandung QR Code (antisipasi Quishing)
      const qrData = await decodeQrFromImageFile(file);
      if (qrData) {
        setDetectedQrPayload(qrData);
        const combinedText = `Peringatan QR Code (Quishing) mengarah ke: ${qrData}`;
        setInputText(combinedText);
        setOcrStatus('QR Code terdeteksi! Menganalisis tautan tujuan...');
        setIsOcrRunning(false);
        await analyzeText(combinedText, 'qr_code');
        return;
      }

      // 2. Ekstrak teks melalui Server OCR jika tersedia
      const apiUrl = process.env.NEXT_PUBLIC_API_URL;
      if (apiUrl) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${apiUrl}/api/scan-image`, {
          method: 'POST',
          body: formData,
        });
        if (res.ok) {
          const data = await res.json();
          setInputText(data.extracted_text);
          setResult(data.analysis);
          setOcrStatus('Teks berhasil diekstrak via Server OCR.');
          setIsOcrRunning(false);
          return;
        }
      }

      // 3. Fallback OCR klien langsung di browser via Tesseract.js
      const Tesseract = await import('tesseract.js');
      const worker = await Tesseract.createWorker('eng');
      const ret = await worker.recognize(file);
      await worker.terminate();

      const cleanedText = ret.data.text.replace(/\s+/g, ' ').trim();
      if (cleanedText) {
        setInputText(cleanedText);
        setOcrStatus('Teks berhasil diekstrak via Browser OCR.');
        await analyzeText(cleanedText, 'ocr');
      } else {
        setOcrStatus('Teks maupun QR Code tidak terbaca jelas pada gambar.');
      }
    } catch {
      setOcrStatus('Gagal membaca gambar. Pastikan gambar berisi teks atau kode QR yang jelas.');
    } finally {
      setIsOcrRunning(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processScreenshotFile(file);
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          processScreenshotFile(file);
          break;
        }
      }
    }
  };

  const clearAll = () => {
    setInputText('');
    setResult(null);
    setPreviewUrl(null);
    setOcrStatus('');
    setDetectedQrPayload(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const renderHighlightedText = (text: string, keywords: string[]) => {
    if (!keywords.length) return text;
    const escaped = keywords.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(regex);

    return parts.map((part, idx) => {
      const isMatch = keywords.some((k) => k.toLowerCase() === part.toLowerCase());
      return isMatch ? (
        <mark
          key={idx}
          className="rounded bg-[#C7F464] px-1 py-0.5 font-bold text-[#171717] underline decoration-[#171717] decoration-2"
        >
          {part}
        </mark>
      ) : (
        <span key={idx}>{part}</span>
      );
    });
  };

  const getRiskBadgeStyle = (level: ScanResult['risk_level']) => {
    if (level === 'berbahaya') {
      return {
        bg: 'bg-rose-600 text-white',
        label: 'BERBAHAYA — INDIKASI KUAT PHISHING',
        Icon: ShieldAlert,
      };
    }
    if (level === 'waspada') {
      return {
        bg: 'bg-amber-400 text-[#171717]',
        label: 'WASPADA — PERLU VERIFIKASI PENGIRIM',
        Icon: AlertTriangle,
      };
    }
    return {
      bg: 'bg-emerald-600 text-white',
      label: 'AMAN — TIDAK TERDETEKSI INDIKASI PHISHING',
      Icon: ShieldCheck,
    };
  };

  return (
    <div className="space-y-8" onPaste={handlePaste}>
      <section className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#171717] bg-[#C7F464] px-3 py-1 text-xs font-bold uppercase tracking-wider">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Hybrid Heuristic + NLP + Screenshot OCR + QR Quishing</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
          Pemindai Pesan, Tautan, Screenshot & QR Mencurigakan
        </h1>
        <p className="max-w-2xl text-sm text-[#525252] sm:text-base">
          Tempelkan teks pesan WhatsApp/SMS/Email atau unggah{' '}
          <span className="font-semibold text-[#171717]">tangkapan layar / kode QR</span> untuk
          mendeteksi rekayasa sosial, <span className="italic">typosquatting</span> domain, dan
          berkas berbahaya.
        </p>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border-2 border-[#171717] bg-white p-5 shadow-[4px_4px_0px_#171717] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="message-input" className="text-sm font-bold">
              Input Teks atau Unggah Screenshot / QR Code
            </label>
            {(inputText || previewUrl) && (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#858585] hover:text-[#171717]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Bersihkan
              </button>
            )}
          </div>

          <div className="rounded-xl border-2 border-dashed border-[#171717]/30 bg-[#F4F2ED]/60 p-3.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {!previewUrl ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#171717] bg-[#C7F464]">
                    <ScanText className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-extrabold">Pindai Screenshot (OCR) & QR Code</p>
                    <p className="text-[11px] text-[#525252]">
                      Unggah foto chat / QR atau tekan <kbd className="font-mono font-bold">Ctrl+V</kbd>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#171717] bg-white px-3 py-1.5 text-xs font-bold transition hover:bg-[#C7F464]"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Pilih Gambar</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#171717]">
                    {isOcrRunning ? 'Memproses Gambar...' : ocrStatus || 'Pratinjau Gambar'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewUrl(null);
                      setOcrStatus('');
                      setDetectedQrPayload(null);
                    }}
                    className="rounded-md p-1 text-[#525252] hover:bg-white hover:text-[#171717]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {detectedQrPayload && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#171717] bg-[#C7F464] px-3 py-1.5 text-xs font-bold">
                    <QrCode className="h-4 w-4 shrink-0" />
                    <span className="truncate">Isi QR: {detectedQrPayload}</span>
                  </div>
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Pratinjau tangkapan layar pesan"
                  className="max-h-36 w-full rounded-lg border border-[#171717]/20 object-contain bg-white"
                />
              </div>
            )}
          </div>

          <textarea
            id="message-input"
            rows={6}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Tempelkan teks pesan di sini, atau unggah screenshot / kode QR di atas..."
            className="w-full rounded-xl border-2 border-[#171717]/20 bg-[#F4F2ED]/50 p-3.5 text-sm leading-relaxed focus:border-[#171717] focus:bg-white focus:outline-none"
          />

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#858585]">
              Coba Skenario Uji Cepat:
            </span>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_MESSAGES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setInputText(sample.text);
                    setResult(null);
                    setPreviewUrl(null);
                    setOcrStatus('');
                    setDetectedQrPayload(null);
                  }}
                  className="rounded-lg border border-[#171717]/30 bg-[#F4F2ED] px-2.5 py-1 text-xs font-semibold transition hover:border-[#171717] hover:bg-[#C7F464]"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              analyzeText(
                inputText,
                detectedQrPayload ? 'qr_code' : previewUrl ? 'ocr' : 'text'
              )
            }
            disabled={!inputText.trim() || isScanning || isOcrRunning}
            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-[#171717] bg-[#171717] px-5 py-3 text-sm font-bold text-[#F4F2ED] transition hover:bg-[#171717]/90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Search className="h-4 w-4" />
            <span>
              {isOcrRunning
                ? 'Memindai Gambar...'
                : isScanning
                ? 'Menganalisis Pola Pesan...'
                : 'Analisis Tingkat Risiko'}
            </span>
          </button>
        </div>

        <div className="rounded-2xl border-2 border-[#171717] bg-white p-5 shadow-[4px_4px_0px_#171717] lg:col-span-6">
          {!result ? (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center">
              <div className="mb-3 rounded-2xl border-2 border-dashed border-[#171717]/30 bg-[#F4F2ED] p-4">
                <ShieldAlert className="h-8 w-8 text-[#858585]" />
              </div>
              <p className="text-sm font-bold">Belum Ada Hasil Pemindaian</p>
              <p className="mt-1 max-w-xs text-xs text-[#858585]">
                Masukkan teks pesan atau unggah screenshot / kode QR di panel kiri lalu tekan tombol
                analisis untuk melihat skor risiko dan indikator teknisnya.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {(() => {
                const badge = getRiskBadgeStyle(result.risk_level);
                const StatusIcon = badge.Icon;
                return (
                  <div className={`flex items-center gap-3 rounded-xl p-3.5 ${badge.bg}`}>
                    <StatusIcon className="h-6 w-6 shrink-0" />
                    <div>
                      <p className="text-xs font-extrabold tracking-wide">{badge.label}</p>
                      <p className="text-xs opacity-90">Kategori: {result.predicted_scam_type}</p>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[#171717]/15 bg-[#F4F2ED] p-3 text-center">
                  <span className="block text-[11px] font-semibold text-[#858585]">Skor Akhir</span>
                  <span className="mt-0.5 block text-xl font-extrabold">
                    {result.final_score}%
                  </span>
                </div>
                <div className="rounded-xl border border-[#171717]/15 bg-[#F4F2ED] p-3 text-center">
                  <span className="block text-[11px] font-semibold text-[#858585]">
                    Heuristik URL
                  </span>
                  <span className="mt-0.5 block text-xl font-extrabold">
                    {result.heuristic_score}%
                  </span>
                </div>
                <div className="rounded-xl border border-[#171717]/15 bg-[#F4F2ED] p-3 text-center">
                  <span className="block text-[11px] font-semibold text-[#858585]">NLP Teks</span>
                  <span className="mt-0.5 block text-xl font-extrabold">{result.nlp_score}%</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#858585]">
                  Sorotan Kata Pemicu dalam Teks
                </span>
                <div className="rounded-xl border border-[#171717]/20 bg-[#F4F2ED]/60 p-3 text-sm leading-relaxed">
                  {renderHighlightedText(inputText, result.highlighted_keywords)}
                </div>
              </div>

              {result.extracted_urls.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#858585]">
                    Tautan Terdeteksi ({result.extracted_urls.length})
                  </span>
                  <div className="space-y-1">
                    {result.extracted_urls.map((url, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-mono text-xs text-rose-900"
                      >
                        <Link2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{url}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#858585]">
                  Temuan & Penjelasan Teknis
                </span>
                <ul className="space-y-1.5 text-xs leading-relaxed">
                  {result.explanation_flags.map((flag, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-lg border border-[#171717]/10 bg-[#F4F2ED] p-2.5"
                    >
                      <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[#171717]" />
                      <span>{flag}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
