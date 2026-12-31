# Agent API (Baca, Tambah, Ubah)

Endpoint di Cloudflare Worker agar AI agent (misalnya bot WhatsApp, Telegram, atau asisten AI pribadi) bisa membaca, menambah, dan memperbarui data WeddingPlanner lewat chat, tanpa login memakai akun Google pemilik dan tanpa menjadi administrator web.

Endpoint ini otomatis nonaktif selama secret `AGENT_API_TOKEN` belum diatur di Cloudflare.

## Keamanan

- Autentikasi: 1 token rahasia `AGENT_API_TOKEN` di Cloudflare Secrets, dikirim sebagai header `Authorization: Bearer <token>`, dibandingkan secara constant-time. Token tidak pernah disimpan di kode/GitHub.
- Rate limit best-effort 60 request/menit per IP di Worker. Untuk batas persisten, tambahkan Rate Limiting Rule di Cloudflare Dashboard untuk path `/api/agent/*`.
- Koleksi yang boleh dibaca: `tasks`, `timelineEvents`, `vendors`, `budgetItems`, `guests`, `seserahanItems`, `maharItems`, `kuaRequirements`, `kuaWorkflowSteps`, `plannerOptions`, plus profil workspace (nama pasangan, tanggal nikah, target anggaran) di ringkasan.
- Tidak bisa diakses agent: `notificationRecipients`, reset data, pengaturan tema, backup.
- Tidak ada operasi hapus permanen. Vendor yang batal cukup diubah statusnya menjadi `Batal` (anggaran terkait otomatis dinolkan). Tambah dan ubah berlaku untuk semua koleksi planner kecuali `plannerOptions` dan `notificationRecipients`.

## Rute

Semua butuh header `Authorization: Bearer <token>`. `POST` juga wajib membawa header `Idempotency-Key` (8–128 karakter huruf/angka/`-`/`_`).

| Rute | Keterangan |
| :--- | :--- |
| `GET /api/agent/summary` | Profil, jumlah data per koleksi, total anggaran, vendor Deal yang belum lunas (beserta sisa & jatuh tempo), tugas terbuka, jadwal persiapan mendatang. |
| `GET /api/agent/collections/:name?limit=200` | Isi koleksi (limit 1–500, default 200). Respons menyertakan `total` dan `truncated`. |
| `GET /api/agent/collections/:name/:id` | Satu dokumen berdasarkan ID. |
| `POST /api/agent/collections/tasks` | Tambah tugas. Wajib `title`. |
| `POST /api/agent/collections/timelineEvents` | Tambah jadwal persiapan. Wajib `title` dan `phase` (harus ada di daftar fase). |
| `POST /api/agent/collections/vendors` | Tambah vendor. Wajib `name` dan `categoryId` (harus ada di daftar kategori). Vendor `Deal` otomatis tersinkron ke `budgetItems`. |
| `POST /api/agent/collections/budgetItems` | Tambah item anggaran. Wajib `name` dan `categoryId`. |
| `POST /api/agent/collections/guests` | Tambah tamu. Wajib `nama`, `tamuDari` (`CPW`/`CPP`), `hubungan` (daftar hubungan). |
| `POST /api/agent/collections/seserahanItems` | Tambah seserahan. Wajib `barang` dan `categoryId` (daftar kategori seserahan). |
| `POST /api/agent/collections/maharItems` | Tambah mahar. Wajib `namaBarang`. |
| `POST /api/agent/collections/kuaRequirements` | Tambah berkas KUA. Wajib `side`, `order`, `label`. |
| `POST /api/agent/collections/kuaWorkflowSteps` | Tambah langkah KUA. Wajib `side`, `stepNumber`, `title`. |
| `PATCH /api/agent/collections/:name/:id` | Ubah sebagian field dokumen. Field identitas (`workspaceId`, `createdBy`, `createdAt`) tidak bisa diubah. |

Contoh:

```bash
curl -H "Authorization: Bearer $AGENT_API_TOKEN" \
  https://<domain-worker>/api/agent/summary
```

## Mengaktifkan Agent API

1. Buat token acak panjang (minimal 32 karakter).
2. Buka **Cloudflare Dashboard -> Workers & Pages -> pilih Worker-mu -> Settings -> Variables and secrets -> Add -> Type: Secret**:
   - Name: `AGENT_API_TOKEN`
   - Value: token acak tadi, lalu klik **Deploy / Save**.
3. Masukkan token yang sama ke konfigurasi AI agent/bot milikmu.
4. Uji `GET /api/agent/summary` dengan token benar (`200`), token salah (`401`), dan `GET /api/agent/collections/notificationRecipients` (`403`).

## Aturan tambah dan ubah data

- Validasi ketat sesuai `firestore.rules`: field di luar skema ditolak (`422`), tanggal harus `YYYY-MM-DD` yang valid, angka `0` sampai `100.000.000.000`, enum harus persis (`Survei`, bukan `Survey`).
- Kategori, fase, dan hubungan tamu harus ada di `plannerOptions`.
- Kunci anti-dobel: ID dokumen diturunkan deterministik dari `Idempotency-Key`, dan catatan kuncinya disimpan terpisah di `workspaces/main/agentMeta`, bukan sebagai field di dokumen planner, agar tidak melanggar `hasOnly`. Kirim ulang dengan kunci dan data yang sama mengembalikan dokumen yang sudah ada (`deduplicated: true`); kunci yang sama dengan data berbeda ditolak `409`.
- Vendor berstatus `Deal` tersinkron ke `budgetItems` dengan mapping yang sama seperti aplikasi web (`budget`=perkiraan, `realisasi`=harga deal, `dpLunas`=deposit, status `Done` bila deposit menutup harga deal, selain itu `On Progress`), dengan ID anggaran deterministik `budget-<idVendor>` agar tidak dobel.
- `PATCH` hanya mengubah field yang dikirim, dengan validasi yang sama. Vendor yang diubah jadi `Deal` tersinkron ke anggaran; vendor yang diubah jadi `Batal` menolkan anggaran terkaitnya (`realisasi`/`dpLunas` `0`, status `Belum`, deadline kosong) agar tidak terhitung dan tidak memicu pengingat.
- Bila tanggal batas/jatuh tempo berubah lewat `PATCH`, `lastNotifiedDate` direset kosong agar pengingat untuk tanggal baru tetap terkirim.
- Setiap dokumen yang dibuat agent mengisi `createdBy`/`updatedBy` dengan `planner-agent` dan `createdAt`/`updatedAt` sebagai Timestamp. `PATCH` memperbarui `updatedBy`/`updatedAt` dan tidak menyentuh `workspaceId`, `createdBy`, atau `createdAt`.
- Body maksimal 16 KB. Respons berisi dokumen hasil baca ulang dari Firestore dan `budgetSync` bila ada sinkronisasi vendor.
