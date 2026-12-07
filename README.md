# StrukPintar

![APILOGY USE CASE](https://img.shields.io/badge/APILOGY%20USE%20CASE-DC2626?style=for-the-badge)

**StrukPintar** adalah aplikasi web berbasis kecerdasan buatan yang memanfaatkan **BigVision Optical Character Recognition (OCR)** dan **Telkom Large Language Model (LLM)** dari Apilogy untuk memindai foto struk belanja Indonesia, merapikan rincian pengeluaran secara otomatis, menampilkan ringkasan grafik, serta mengekspor laporan ke Microsoft Excel (`.xlsx`) lengkap dengan foto struk asli.

> **Inovator:** Alamsyah Sahlan  
> **Kategori Program:** Apilogy Use Case  
> **Infrastruktur:** Vercel Cloud Platform (Web & Serverless API)

- **Coba Aplikasi Online:** https://strukpintar-ai.vercel.app
- **Kode Sumber (GitHub):** https://github.com/AlamsyahSahlan/strukpintar-ai

---

## Fitur Utama

1. **Pindai Foto Struk:** Unggah foto atau pakai kamera langsung untuk membaca nama toko, tanggal, daftar barang, dan total belanja.
2. **Pembacaan Otomatis:** Memakai layanan Apilogy Telkom Indonesia (BigVision untuk membaca teks dari gambar dan Telkom Large Language Model untuk merapikan data). Jika belum diatur, aplikasi tetap jalan otomatis dengan mode lokal.
3. **Grafik & Filter:** Melihat ringkasan belanja, grafik kategori, cari nama toko/barang, dan saring berdasarkan tanggal.
4. **Unduh & Buka Excel (`.xlsx`):** Laporan rapi (huruf Times New Roman, format Rupiah, rumus otomatis, dan foto struk asli langsung di dalam file Excel).

---

## Yang Perlu Diinstal di Komputer

1. **Node.js** (versi 20 ke atas): https://nodejs.org
2. **Visual Studio Code** (atau editor kode lain): https://code.visualstudio.com
3. **Git** *(opsional, jika ingin unduh lewat perintah)*: https://git-scm.com

---

## Cara Menjalankan Proyek (Langkah demi Langkah)

### 1. Unduh Folder Proyek
Pilih salah satu cara:
- **Cara mudah (ZIP):** Klik tombol hijau **Code** di halaman GitHub ini → pilih **Download ZIP** → ekstrak ke folder komputer (contoh: `D:\strukpintar-ai`).
- **Cara cepat (Git):**
  ```bash
  git clone https://github.com/AlamsyahSahlan/strukpintar-ai.git
  ```

### 2. Buka di Visual Studio Code
1. Buka **Visual Studio Code**.
2. Klik **File** → **Open Folder...** → pilih folder `strukpintar-ai`.
3. Buka terminal lewat menu **Terminal** → **New Terminal** (atau tekan `Ctrl` + `` ` ``).

### 3. Pasang Paket Proyek
Ketik perintah ini di terminal lalu tekan **Enter**:
```bash
npm install
```

### 4. Atur Kunci Apilogy *(Opsional)*
Boleh dilewati jika hanya ingin mencoba mode lokal.

Jika punya kunci Apilogy, salin file `.env.example` menjadi `.env`, lalu isi:
```env
APILOGY_OCR_KEY=kunci_bigvision_ocr_anda
APILOGY_LLM_KEY=kunci_telkom_llm_anda
```

### 5. Jalankan Aplikasi
Ketik perintah ini di terminal:
```bash
npm run dev
```
Buka alamat `http://localhost:5173` di browser Anda. Selesai!

---

## Cara Mengonlinekan (Deploy) ke Vercel

1. Masuk ke https://vercel.com menggunakan akun GitHub.
2. Klik **Add New...** → **Project** → pilih repositori **strukpintar-ai**.
3. *(Opsional)* Isi **Environment Variables**: `APILOGY_OCR_KEY` dan `APILOGY_LLM_KEY`.
4. Klik **Deploy** dan tunggu sampai link web aktif.

---

## Perintah Tambahan

| Kebutuhan | Perintah |
| --- | --- |
| Jalankan pengujian | `node --test tests/receiptExtraction.test.mjs tests/excelAndStorage.test.mjs` |
| Cek kerapian kode | `npm run lint` |
| Buat versi produksi | `npm run build` |

---

## Catatan

- Selalu cek kembali hasil baca struk dengan nota asli sebelum disimpan.
- Data tersimpan di browser perangkat Anda. Unduh file Excel secara berkala sebagai cadangan.
