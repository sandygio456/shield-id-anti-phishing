# SHIELD.ID (v7) — Platform Deteksi Phishing Hybrid (Teks + OCR + QR + Punycode), Progres Responden 4 Tahap, Reliabilitas Cronbach's Alpha & PostgreSQL Ready

Versi 7 merupakan paket siap produksi lapangan (*field deployment*) dengan pelacak progres 4 tahap responden, validasi anti-duplikasi kode peserta, analisis kecepatan respons & reliabilitas kuesioner (*Cronbach's Alpha*), dekoder QR Code (*Quishing*), deteksi *IDN Punycode Homograph*, koneksi PostgreSQL persisten (`DATABASE_URL`), serta fitur administrasi lapangan (Reset Data Uji Coba & Ubah Kata Sandi Staf).

## Pembaruan Utama Versi 7

1. **Pelacak Progres 4 Tahap & Anti-Duplikasi Kode Responden (`/simulasi`, `/edukasi`, `/sus`):**
   - Komponen `RespondentStepper` otomatis memantau status penyelesaian setiap tahap (**1. Pre-Test Set A → 2. Edukasi Mikro → 3. Post-Test Set B → 4. Kuesioner SUS**) untuk Kode Responden aktif.
   - Mencegah pengiriman ganda pada tahap yang sudah selesai untuk Kode Responden yang sama.
2. **Analisis Kecepatan Respons & Reliabilitas Instrumen (*Cronbach's Alpha* $\alpha$) di Dashboard & PDF:**
   - Menghitung penurunan waktu berpikir responden (*Pre-Test* vs. *Post-Test* dalam detik) beserta uji signifikan statistiknya.
   - Menghitung koefisien reliabilitas internal ***Cronbach's Alpha* ($\alpha$)** dan rata-rata skor setiap butir pernyataan SUS (P1–P10) secara otomatis.
3. **Deteksi *IDN Punycode Homograph* & Dekoder QR Code (*Quishing*) (`/`):**
   - Mendeteksi domain palsu yang menyisipkan karakter Unicode/Kiril mirip huruf Latin (`xn--...`).
   - Membaca tautan tersembunyi di dalam gambar kode QR (*Quishing*) secara otomatis saat pengguna mengunggah gambar di halaman Pemindai.
4. **Persistensi Database Cloud (PostgreSQL + SQLite Fallback) & Korpus *Active Learning*:**
   - Mendukung variabel lingkungan `DATABASE_URL` (PostgreSQL seperti Supabase/Neon) maupun SQLite lokal secara otomatis, serta menyimpan sampel baru hasil moderasi Validator ke tabel `corpus_samples`.
5. **Kontrol Lapangan Admin (`/dashboard`):**
   - Fitur **Reset Data Uji Coba** (dengan verifikasi kata sandi) untuk membersihkan data simulasi sebelum pengambilan data responden nyata.
   - Fitur **Ubah Kata Sandi Staf** (`POST /api/auth/change-password`).

---

## Cara Menjalankan di VS Code

### 1. Terminal 1 — Backend FastAPI
```powershell
cd backend
python -m pip install -r requirements.txt
python evaluate_model.py
python -m uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Terminal 2 — Frontend Next.js
```powershell
cd frontend
npm.cmd install
copy .env.local.example .env.local
npm.cmd run dev
```

Akses **`http://localhost:3000`** di browser (Admin: `admin@shield.id` / `admin123`, Validator: `validator@shield.id` / `validator123`).
