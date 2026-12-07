# StrukPintar — Pencatat Pengeluaran & Pemindai Struk Belanja

Aplikasi web untuk mencatat pengeluaran harian dari foto struk belanja Indonesia (minimarket, restoran, hingga Stasiun Pengisian Bahan Bakar Umum / SPBU), lengkap dengan grafik ringkasan dan ekspor laporan Microsoft Excel (`.xlsx`) berformat rapi beserta foto struk aslinya.

## Link Hasil Deploy (Bisa Langsung Dicoba)

- **Aplikasi Online (Vercel):** https://strukpintar-ai.vercel.app
- **Repositori GitHub:** https://github.com/AlamsyahSahlan/strukpintar-ai

---

## Fitur Utama

- **Pindai Foto Struk & Kamera Langsung:** Unggah 1 atau beberapa foto nota sekaligus, atau foto langsung lewat kamera perangkat.
- **Pembacaan Teks & Perapian Data Otomatis:** Menggunakan Optical Character Recognition (OCR) BigVision dan Large Language Model (LLM) Telkom / WatsonX dari Apilogy Telkom Indonesia melalui server belakang (`api/`). Jika server atau kunci belum diatur, aplikasi otomatis beralih ke pembacaan lokal di browser.
- **Multi-Buku Laporan:** Buat dan kelola beberapa buku laporan terpisah (misalnya laporan per bulan atau per kegiatan).
- **Grafik & Filter Lengkap:** Ringkasan pengeluaran, grafik kategori, tren harian/mingguan, pencarian nama toko/barang, dan penyaringan berdasarkan rentang tanggal.
- **Unduh & Buka Ulang Microsoft Excel (`.xlsx`):**
  - Menggunakan huruf **Times New Roman**, format Rupiah otomatis (`Rp 500.000`), rumus Excel aktif (`SUM`, `COUNTIF`, `SUMIF`), dan tampilan tabel rapi.
  - Terdiri dari 4 lembar kerja: **Laporan Pengeluaran** (langsung menampilkan foto struk di setiap baris transaksi), **Rincian Per Barang**, **Ringkasan Kategori**, dan **Lampiran Foto Struk** ukuran besar.
  - File Excel hasil unduhan bisa dibuka kembali di aplikasi lewat tombol **Buka File Excel**.

---

## Alat yang Perlu Disiapkan

Sebelum memulai di komputer sendiri, pastikan sudah menginstal:

1. **Node.js** (disarankan versi 20 atau terbaru) — unduh di https://nodejs.org
2. **Visual Studio Code** (atau editor kode lain seperti Cursor, Windsurf, atau WebStorm) — unduh di https://code.visualstudio.com
3. **Git** (opsional, jika ingin mengunduh lewat perintah terminal) — unduh di https://git-scm.com

---

## Panduan Langkah demi Langkah (Dari Awal Sampai Jalan)

### Langkah 1: Unduh Folder Proyek dari GitHub

Pilih salah satu cara berikut:

**Cara A — Pakai tombol Download ZIP (paling mudah):**
1. Buka halaman repositori: https://github.com/AlamsyahSahlan/strukpintar-ai
2. Klik tombol hijau **Code** di kanan atas, lalu pilih **Download ZIP**.
3. Ekstrak file ZIP tersebut ke folder yang mudah diingat (contoh: `D:\strukpintar-ai`).

**Cara B — Pakai perintah Git di terminal:**
```bash
git clone https://github.com/AlamsyahSahlan/strukpintar-ai.git
cd strukpintar-ai
```

### Langkah 2: Buka Folder Proyek di Visual Studio Code

1. Buka aplikasi **Visual Studio Code**.
2. Klik menu **File** → **Open Folder...**
3. Pilih folder `strukpintar-ai` yang baru saja diekstrak atau di-clone, lalu klik **Select Folder**.
4. Jika muncul pertanyaan *"Do you trust the authors of the files in this folder?"*, klik **Yes, I trust the authors**.

*(Jika memakai editor lain seperti Cursor atau WebStorm, caranya sama: pilih menu **File → Open Folder** lalu arahkan ke folder `strukpintar-ai`.)*

### Langkah 3: Buka Terminal di Visual Studio Code

1. Di Visual Studio Code, klik menu atas **Terminal** → **New Terminal** (atau tekan tombol **`Ctrl` + `` ` ``** di keyboard).
2. Pastikan alamat folder di terminal sudah berada di dalam folder `strukpintar-ai`.

### Langkah 4: Pasang Semua Paket Proyek

Ketik perintah berikut di terminal lalu tekan **Enter**:

```bash
npm install
```

Tunggu sampai proses selesai dan muncul folder `node_modules`.

### Langkah 5: Atur Kunci Apilogy (Opsional)

Langkah ini **opsional**. Jika dilewati, aplikasi tetap bisa berjalan normal menggunakan pembacaan lokal.

Jika ingin memakai layanan Application Programming Interface (API) Apilogy Telkom Indonesia:
1. Salin file `.env.example` menjadi file baru bernama `.env` di folder utama proyek.
2. Isi kunci akses Anda di dalam file `.env` (tanpa awalan `VITE_` agar kunci rahasia tidak terbuka ke browser):

```env
APILOGY_OCR_KEY=isi_kunci_bigvision_ocr_anda
APILOGY_LLM_KEY=isi_kunci_telkom_llm_anda
WATSONX_BEARER_TOKEN=
```

*(Catatan: `WATSONX_BEARER_TOKEN` boleh dikosongkan kecuali Anda memakai model WatsonX yang memerlukan token tambahan.)*

### Langkah 6: Jalankan Aplikasi di Komputer

Ketik perintah berikut di terminal:

```bash
npm run dev
```

Setelah muncul alamat seperti `http://localhost:5173/`, buka alamat tersebut di browser (Google Chrome, Microsoft Edge, atau lainnya). Aplikasi siap digunakan.

---

## Pengujian & Build Produksi

Untuk memastikan semua fungsi berjalan normal sebelum diunggah ke hosting:

1. **Jalankan pengujian otomatis (pembacaan struk & ekspor/impor Excel):**
   ```bash
   node --test tests/receiptExtraction.test.mjs tests/excelAndStorage.test.mjs
   ```
2. **Cek kerapian kode (linter):**
   ```bash
   npm run lint
   ```
3. **Uji kompilasi produksi (build):**
   ```bash
   npm run build
   ```

---

## Cara Deploy (Mengonlinekan) ke Vercel

Aplikasi ini sudah disiapkan agar langsung berjalan di Vercel lengkap dengan fungsi server di folder `api/`.

1. Buat atau masuk ke akun Vercel di https://vercel.com (bisa login langsung dengan akun GitHub).
2. Klik **Add New...** → **Project**, lalu pilih repositori **strukpintar-ai** dari GitHub Anda.
3. Framework **Vite** akan terdeteksi otomatis (biarkan pengaturan build bawaan).
4. *(Opsional)* Buka bagian **Environment Variables** dan tambahkan variabel berikut jika ingin mengaktifkan Apilogy untuk semua pengunjung:
   - `APILOGY_OCR_KEY`
   - `APILOGY_LLM_KEY`
   - `WATSONX_BEARER_TOKEN` *(opsional)*
5. Klik tombol **Deploy** dan tunggu sekitar 1 menit sampai muncul link web online Anda (contoh: `https://strukpintar-ai.vercel.app`).

---

## Struktur Folder Proyek

```text
strukpintar-ai/
├── api/                         # Fungsi server Vercel (/api/ocr, /api/llm, /api/status)
│   ├── llm.js
│   ├── ocr.js
│   └── status.js
├── public/                      # Ikon aplikasi
├── src/
│   ├── components/              # Komponen tampilan (Header, Uploader, Form, Grafik, Tabel, Modal Detail)
│   ├── data/                    # Contoh data struk untuk uji coba
│   ├── services/                # Layanan pembacaan struk & ekspor/impor Excel + penyimpanan lokal
│   ├── types/                   # Tipe data TypeScript
│   ├── utils/                   # Format tanggal, Rupiah, dan kompresi foto
│   └── App.tsx                  # Halaman utama aplikasi
├── tests/                       # Pengujian otomatis
├── .env.example                 # Contoh pengaturan variabel lingkungan
├── package.json                 # Daftar paket dan perintah proyek
├── vercel.json                  # Konfigurasi routing Vercel
└── vite.config.ts               # Konfigurasi Vite & jalur API lokal
```

---

## Catatan Penggunaan

- Jika foto struk buram atau tidak terbaca, aplikasi akan memberi tahu dan tidak membuat data karangan; silakan foto ulang atau isi manual.
- Selalu periksa kembali nama toko, tanggal, daftar barang, dan total harga sebelum menyimpan.
- Data disimpan di browser perangkat Anda sendiri. Gunakan tombol **Unduh Excel (.xlsx)** secara berkala sebagai cadangan.
