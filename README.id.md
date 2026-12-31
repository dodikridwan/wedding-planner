[English](./README.md) | Bahasa Indonesia

# WeddingPlanner

Aplikasi perencana pernikahan personal yang dirancang untuk dipakai bersama oleh satu pasangan. Berjalan di paket gratis (Firebase Spark, Cloudflare Workers Free, dan Google Apps Script) dengan akses login Google khusus 2 akun, pengingat email harian, ekspor ringkasan PDF, serta Agent API opsional untuk memperbarui data langsung lewat chat AI.

![Banner WeddingPlanner](./public/og-image.png)

## Fitur utama

- **Rincian Biaya & Total Biaya** dalam Rupiah lengkap dengan status pembayaran dan Jatuh Tempo
- **Vendor** dengan sinkronisasi otomatis ke Rincian Biaya saat status vendor diubah ke `Deal`
- **Daftar Tamu** terpisah antara Pihak Wanita dan Pihak Pria
- **Seserahan & Mahar** dengan perbandingan target anggaran dan realisasi
- **Berkas & Alur KUA** untuk kedua pihak beserta progres kelengkapannya
- **Daftar Tugas (Batas Waktu)** dan **Jadwal Persiapan** menuju hari H
- **Ringkasan PDF 2 halaman** siap cetak (tanpa mencantumkan nama tamu individu agar privasi tetap terjaga)
- **Pengingat email harian** pukul 08.00 WIB untuk item H-7, H-3, H-1, H-0, dan yang melewati batas/jatuh tempo via Cloudflare Cron + Google Apps Script
- **Mode terang/gelap dengan 6 pilihan warna aksen** serta ruang kerja contoh terpisah untuk mencoba aplikasi tanpa mengganggu data asli

## Agent API untuk Integrasi Chat AI (Opsional)

WeddingPlanner sudah menyediakan REST API bawaan di Cloudflare Worker (`/api/agent/*`) agar kamu bisa menghubungkan bot atau asisten AI pribadi (seperti bot WhatsApp atau Telegram) untuk mengecek ringkasan biaya, menambah tugas, mencatat DP vendor, atau memperbarui Jadwal Persiapan langsung lewat chat tanpa membuka dashboard web.

Pembatasan keamanannya dibuat ketat sejak awal:

- Otomatis nonaktif selama secret `AGENT_API_TOKEN` belum diisi di Cloudflare
- Menggunakan token bearer terpisah dengan perbandingan constant-time (tanpa login Google pemilik dan tanpa hak administrator)
- Mewajibkan header `Idempotency-Key` pada setiap permintaan `POST` agar pengiriman ulang tidak membuat data ganda
- Tidak bisa mengakses daftar penerima notifikasi, pengaturan tema, backup, atau reset data
- Tanpa endpoint hapus permanen: vendor yang batal cukup diubah statusnya menjadi `Batal` dan anggaran terkaitnya otomatis dinolkan

Daftar lengkap endpoint dan aturan validasinya ada di [docs/agent-api.md](./docs/agent-api.md).

## Stack teknologi

- Frontend: React 19, Vite, TypeScript, Tailwind CSS
- Autentikasi & database: Firebase Authentication (Google) dan Cloud Firestore
- Hosting, API & cron harian: Cloudflare Workers (Static Assets + Cron Trigger)
- Pengirim email: Google Apps Script Web App (`scripts/apps-script/Code.gs`)

## Pasang sendiri (Self-host)

### Prasyarat

- Node.js 20+ (disarankan Node.js 22) dan npm
- Akun Firebase paket Spark (gratis), dengan Google Sign-In dan Cloud Firestore aktif
- Akun Cloudflare paket Free
- Opsional: akun Gmail khusus pengirim untuk pengingat email harian lewat Google Apps Script

### 1. Clone dan pasang dependensi

```bash
git clone https://github.com/dodikridwan/wedding-planner.git
cd wedding-planner
npm install
```

### 2. Isi konfigurasi Firebase dan email pasangan

Ganti nilai placeholder pada 4 berkas berikut dengan proyek Firebase dan 2 email akun Google kalian:

1. `firebase-applet-config.json`: isi konfigurasi web app Firebase (`projectId`, `appId`, `apiKey`, `authDomain`, `storageBucket`, `messagingSenderId`).
2. `firestore.rules`: ganti `partner1@example.com` dan `partner2@example.com` di dalam `isAllowedCouple()`, lalu publikasikan aturan tersebut lewat Firebase Console (Firestore Database -> Rules).
3. `wrangler.jsonc`: isi `FIREBASE_PROJECT_ID` dan `ALLOWED_EMAILS` (pisahkan dengan koma, huruf kecil).
4. `src/utils/access.ts` (atau buat file `.env` lokal dari `.env.example`): isi 2 email Google yang diizinkan (`VITE_ALLOWED_EMAILS`).

Jalankan secara lokal untuk memastikan semua berjalan normal:

```bash
npm run dev
```

Aplikasi terbuka di `http://localhost:3000`.

### 3. Deploy ke Cloudflare Workers

1. Push repositori yang sudah kamu konfigurasi ke repositori GitHub privat milikmu sendiri.
2. Buka **Cloudflare Dashboard -> Workers & Pages -> Create -> Workers -> Connect to Git**, lalu sambungkan repositorimu dengan pengaturan:
   - Production branch: `main`
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Build variable: `NODE_VERSION` = `22`
3. Buka **Firebase Console -> Authentication -> Settings -> Authorized domains**, lalu tambahkan domain Worker Cloudflare kamu (`<nama-worker>.workers.dev` atau custom domain) agar login Google berfungsi di produksi.

### 4. Atur secret lewat Cloudflare Dashboard

Jangan pernah meng-commit secret, `.env*`, `.dev.vars`, atau file JSON Service Account Firebase ke Git.

Buka **Cloudflare Dashboard -> Workers & Pages -> pilih Worker-mu -> Settings -> Variables and secrets -> Add -> Type: Secret**, lalu tambahkan:

| Nama secret | Digunakan untuk | Sumber nilai |
| :--- | :--- | :--- |
| `FIREBASE_CLIENT_EMAIL` | Pengingat email & Agent API | `client_email` dari file JSON Service Account Firebase |
| `FIREBASE_PRIVATE_KEY` | Pengingat email & Agent API | `private_key` dari file JSON Service Account Firebase |
| `APPS_SCRIPT_URL` | Pengingat email harian | URL Web App hasil deploy Google Apps Script |
| `APPS_SCRIPT_SECRET_TOKEN` | Pengingat email harian | String acak yang sama dengan `SECRET_TOKEN` di Apps Script |
| `AGENT_API_TOKEN` | Agent API (opsional) | Token acak minimal 32 karakter untuk bot AI pribadimu |

### 5. Pasang pengingat email harian (Opsional)

1. Buka [script.google.com](https://script.google.com) menggunakan akun Gmail yang akan dipakai sebagai pengirim.
2. Buat proyek baru lalu tempel seluruh isi `scripts/apps-script/Code.gs`.
3. Buka **Project Settings -> Script Properties**, tambahkan `SECRET_TOKEN` (harus sama persis dengan `APPS_SCRIPT_SECRET_TOKEN` di Cloudflare) dan opsional `SENDER_NAME`.
4. Klik **Deploy -> New deployment -> Web app** dengan pengaturan **Execute as: Me** dan **Who has access: Anyone**.
5. Salin URL Web App yang dihasilkan ke secret `APPS_SCRIPT_URL` di Cloudflare Dashboard.

### Perintah penting

```bash
npm run lint    # Cek tipe TypeScript dan aturan keamanan Firestore
npm test        # Jalankan seluruh unit test
npm run build   # Build produksi ke folder dist/
npm run preview # Pratinjau hasil build secara lokal
```

## Ingin langsung siap pakai?

Kalau kamu dan pasangan ingin memakai WeddingPlanner tanpa repot menyiapkan Firebase, aturan Firestore, Cloudflare Workers, Google Apps Script, atau integrasi bot AI sendiri, silakan hubungi saya lewat [Telegram](https://t.me/dodikridwan) atau [Instagram](https://instagram.com/dodikridwan) untuk dibantu setup instance privat yang siap pakai.

## Support

Kalau proyek ini bermanfaat buat kamu, silakan kasih star di repo ini atau kirim dukungan lewat Trakteer:

[![Trakteer](https://img.shields.io/badge/TRAKTEER-SUPPORT%20ME-be1e2d?style=for-the-badge)](https://trakteer.id/dodikridwan/tip)

## License

Didistribusikan di bawah [PolyForm Noncommercial License 1.0.0](./LICENSE). Gratis untuk pemakaian pribadi dan non-komersial. Penggunaan komersial, perusahaan, atau penjualan ulang tidak diperbolehkan tanpa izin tertulis.

---

> Find me on [Telegram](https://t.me/dodikridwan) · [Instagram](https://instagram.com/dodikridwan)
