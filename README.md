# StrukPintar

Jika foto struk tidak terbaca, aplikasi menampilkan pemberitahuan. Coba foto ulang atau isi data secara manual; aplikasi tidak membuat struk pengganti dari nama file. Periksa hasil pembacaan dengan struk asli sebelum menyimpan.

Tombol contoh struk menggunakan data contoh untuk uji coba.

## Deploy ke Vercel

1. Sambungkan proyek ini ke Vercel (preset Vite terdeteksi otomatis).
2. Jika ingin mengaktifkan Apilogy Telkom Indonesia untuk semua pengguna, tambahkan variabel lingkungan di pengaturan Vercel (tanpa awalan `VITE_` agar kunci rahasia tidak terbuka di browser):
   - `APILOGY_OCR_KEY`
   - `APILOGY_LLM_KEY`
   - `WATSONX_BEARER_TOKEN` (opsional, hanya jika memakai WatsonX)
3. Pemanggilan Apilogy berjalan lewat fungsi server Vercel di folder `api/` (`/api/ocr`, `/api/llm`, `/api/status`).

## Pengujian

Jalankan pengujian dengan `node --test tests/receiptExtraction.test.mjs tests/excelAndStorage.test.mjs`.

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
