Mohon maaf! Sebelumnya saya mencoba meringkasnya agar tidak terlalu panjang, sehingga detail-detail teknis yang krusial (seperti isi lengkap *System Prompt*, alur kode *Node.js*, *RBAC*, dan *Audit Log*) malah terpotong.

Ini adalah **Master PRD (Versi Lengkap & Tanpa Dipangkas)**. Dokumen ini menggabungkan kedalaman sistem dari respons pertama hingga terakhir, khusus untuk kursus tunggal gratis **"Voicing The Mute"** menggunakan **Node.js, Database NoSQL (JSON), dan Groq API**.

---

# MASTER PRODUCT REQUIREMENTS DOCUMENT (PRD)
**Nama Produk:** Admin Dashboard MOOC - "Voicing The Mute"
**Arsitektur:** Single-Course, 100% Free Access, AI-Gamified Learning
**Tech Stack:** Node.js (Backend), NoSQL/JSON Database, Groq Cloud API (AI Generator)
**Batasan Dokumen:** Fokus penuh pada Fungsionalitas, Logika Backend, Struktur Data, dan Integrasi AI (Tanpa membahas UI/UX & Tanpa Sistem Pembayaran).

---

## 1. Tujuan Produk (Product Objective)
Membangun sistem kendali pusat (*backend* & *dashboard logic*) bagi pengelola platform MOOC *"Voicing The Mute"* untuk:
1. Mengelola informasi (metadata) dan struktur kurikulum kursus secara dinamis tanpa perlu mengubah kode sumber (*hardcode*).
2. Menciptakan materi permainan interaktif (Gamifikasi) berbasis gambar secara instan menggunakan bantuan AI (Groq API) melalui instruksi percakapan (*chat prompt*).
3. Merekam umpan balik (*feedback*) dan laporan hasil belajar/bermain siswa secara *real-time* ke dalam database.
4. Memantau analitik keterlibatan siswa (*engagement*), memoderasi komunitas, dan mengelola penerbitan sertifikat kelulusan.

---

## 2. Pembagian Peran & Hak Akses (Role-Based Access Control / RBAC)
Meskipun hanya mengelola 1 kursus gratis, sistem tetap membagi hak akses Admin untuk keamanan:
1. **Super Admin:** Akses penuh ke seluruh modul, termasuk pengaturan kunci API Groq (*API Key*), manajemen akun admin lain, dan melihat *Audit Trail* (log aktivitas).
2. **Curriculum & AI Admin:** Fokus pada pengelolaan metadata kursus, penyusunan Bab & Materi, pengunggahan aset gambar, serta pembuatan game interaktif menggunakan Groq AI.
3. **Support & Community Admin:** Fokus pada manajemen data siswa (*reset password*, blokir akun), moderasi tanya-jawab (Q&A), persetujuan testimoni, dan penerbitan/pencabutan sertifikat.

---

## 3. Kebutuhan Fungsional (Functional Requirements)

### Modul 1: Manajemen Metadata Kursus ("Voicing The Mute")
ID Kursus (`course_voicing_the_mute`) sudah ditanam di dalam kode Node.js. Tidak ada fitur *Create* atau *Delete* kursus. Admin hanya melakukan **READ** dan **UPDATE** pada data induk berikut:
*   **Identitas Utama:** Judul Kursus (Default: *Voicing The Mute*), Sub-judul/Slogan, dan Deskripsi Lengkap (mendukung format HTML/Markdown untuk penjelasan silabus dan tujuan belajar).
*   **Aset Media Promosi:** URL gambar *Banner/Thumbnail* utama dan URL video *Trailer/Preview* kursus.
*   **Metadata SEO:** Pengaturan *Meta Title*, *Meta Description*, dan *Keywords* agar halaman kursus mudah ditemukan di mesin pencari.
*   **Status Operasional Kursus:**
    *   *Open:* Siswa baru dapat mendaftar dan mengakses materi.
    *   *Closed:* Pendaftaran siswa baru ditutup sementara, namun siswa lama tetap bisa belajar.
    *   *Maintenance:* Akses ruang belajar ditutup sementara untuk seluruh siswa (ketika Admin sedang merombak kurikulum besar-besaran).
*   **Parameter Kelulusan (Certificate Rules):**
    *   Mengatur persentase minimal penyelesaian seluruh materi (misal: wajib 100%).
    *   Mengatur nilai rata-rata minimal (*passing grade*) dari seluruh Kuis dan Game AI (misal: minimal skor rata-rata 80).

### Modul 2: Manajemen Kurikulum Standar
Admin memiliki kendali **Full CRUD** (*Create, Read, Update, Delete*) terhadap struktur materi di dalam kursus *"Voicing The Mute"* dengan hierarki: **Bab (Module) -> Materi (Lesson)**.

**A. Pengelolaan Bab (Modules):**
*   Menambah, mengubah judul/deskripsi singkat, dan menghapus Bab.
*   Mengatur urutan Bab (*order index*: 1, 2, 3, dst).
*   Mengatur status Bab (*Published* / *Draft*).

**B. Pengelolaan Materi (Lessons) di dalam Bab:**
*   Menambah, mengubah judul, menghapus, dan mengatur urutan materi di dalam Bab.
*   **Aturan Prasyarat (Sequential Locking):** Penanda *boolean* (`require_previous: true/false`). Jika `true`, siswa wajib menyelesaikan materi sebelumnya (atau lulus *passing grade* jika materi sebelumnya adalah kuis/game) sebelum bisa membuka materi ini.
*   **Estimasi Waktu Belajar:** Input angka (dalam menit) untuk memberi tahu siswa estimasi waktu penyelesaian materi tersebut.
*   **Status Publikasi:** *Published* (tampil ke siswa) atau *Draft* (masih diedit Admin).
*   **Tipe Materi Standar (Non-AI):**
    1.  *Video:* Menyimpan URL Video (YouTube/Vimeo/Cloud Storage), transkrip teks (opsional, penting untuk aksesibilitas kursus *"Voicing The Mute"*), dan durasi.
    2.  *Artikel/Bacaan:* Menyimpan konten teks panjang (Markdown/HTML).
    3.  *File/Dokumen:* Menyimpan URL file unduhan (PDF modul, *cheatsheet* gambar isyarat, dll) beserta ukuran file.
    4.  *Kuis Standar:* Menyimpan array pertanyaan pilihan ganda, opsi jawaban, kunci jawaban, dan teks penjelasan (*explanation*) jika siswa menjawab benar/salah.

### Modul 3: AI-Powered Game Builder (Integrasi Groq API)
Ketika Admin membuat materi baru dan memilih **Tipe Materi: Game Interaktif (`ai_game`)**, sistem menyediakan alur kerja khusus berbasis AI:

**A. Manajemen Aset Gambar Game:**
*   **Upload Gambar:** Admin dapat mengunggah satu atau banyak gambar (misal: foto gerakan tangan bahasa isyarat, ilustrasi ekspresi wajah, ikon).
*   **Pemrosesan Backend (Node.js):** Setiap gambar yang diunggah otomatis dikompresi oleh Node.js (menggunakan *library* seperti `sharp` ke format `.webp`) lalu disimpan ke *storage* untuk menghasilkan URL publik.
*   **Atribut Wajib Gambar:** Untuk setiap gambar, Admin **wajib** mengisi dua *field*:
    1.  `name` (ID unik tanpa spasi untuk dipanggil AI, contoh: `isyarat_tolong`, `isyarat_makan`).
    2.  `alt` (Penjelasan detail tentang gambar tersebut dan artinya, contoh: *"Tangan kanan mengetuk dada dua kali yang berarti meminta tolong"*). Data `alt` ini akan digunakan AI untuk membuat soal dan memberikan *feedback* penjelasan ke siswa!

**B. Pembuatan & Revisi Game via Chat AI:**
*   **Input Prompt Awal:** Admin mengetikkan konsep game yang diinginkan di kolom chat (Contoh: *"Buatkan game mencocokkan gambar (memory card) atau tebak gambar pilihan ganda dari semua aset gambar di atas. Beri nyawa 3 kali dan timer 15 detik per soal. Jika siswa salah pilih, tampilkan penjelasan berdasarkan deskripsi alt gambar"*).
*   **Iterasi / Revisi Berkelanjutan (Chat Memory):** Jika hasil game pertama kurang memuaskan, Admin bisa lanjut mengetik di chat (Contoh: *"Tolong tambahkan efek animasi saat jawaban benar, dan ubah skor kelulusannya jadi 80"*). Node.js akan mengirimkan kode HTML sebelumnya beserta instruksi baru tersebut ke Groq API untuk direvisi.
*   **Manual Code Override:** Admin tetap diberikan akses untuk melihat dan mengedit langsung teks kode HTML/CSS/JS hasil buatan AI jika ingin mengubah teks kecil tanpa harus memanggil ulang API AI.
*   **Pengaturan Passing Score:** Admin menentukan skor minimal (0-100) agar siswa dinyatakan "Lulus" pada game ini.

### Modul 4: Manajemen Siswa & Laporan Pembelajaran (Learning Reports)
*   **Manajemen Akun Siswa:**
    *   Melihat daftar seluruh siswa terdaftar, mencari berdasarkan nama/email, dan memfilter berdasarkan progres belajar (Belum Mulai, Sedang Belajar, Lulus).
    *   Fitur *Account Control*: *Suspend/Ban* akun siswa yang melanggar aturan komunitas, *Force Reset Password*, dan ubah email manual.
*   **Override Progres Manual:** Admin dapat mencentang "Selesai" secara manual pada materi tertentu untuk siswa tertentu jika siswa tersebut mengalami kendala teknis di perangkatnya.
*   **Laporan Detail Game AI (Student Game Reports):**
    *   Admin dapat membuka profil siswa dan melihat rekam jejak permainan mereka di setiap materi `ai_game`.
    *   Data yang ditampilkan ke Admin meliputi:
        *   Status Kelulusan Game (*Passed / Failed*).
        *   Skor Tertinggi (*High Score*) & Skor Terakhir.
        *   Total Percobaan (*Total Attempts* - berapa kali siswa mengulang game tersebut).
        *   **AI Feedback & Error Logs:** Ringkasan kualitatif yang dikirim oleh game saat selesai dimainkan (Contoh: *"Percobaan ke-2 (Skor 70): Siswa menjawab benar pada isyarat_makan, namun salah 2 kali saat membedakan isyarat_tolong dan isyarat_maaf"*).
*   **Manajemen Sertifikat:**
    *   Daftar seluruh sertifikat yang telah diterbitkan sistem beserta ID uniknya (misal: `VTM-2025-0001`).
    *   Fitur **Revoke Certificate** (mencabut sertifikat jika ditemukan kecurangan) dan **Manual Issue** (menerbitkan sertifikat secara paksa).

### Modul 5: Moderasi Komunitas, Diskusi & Pengumuman
*   **Moderasi Diskusi per Materi (Q&A):**
    *   Melihat seluruh komentar/pertanyaan siswa yang masuk di seluruh materi kursus dalam satu *inbox* terpusat.
    *   Membalas pertanyaan siswa (balasan otomatis diberi lencana "Official Admin/Instructor").
    *   Menyematkan (*Pin*) diskusi penting ke bagian atas materi, atau menghapus (*Delete*) komentar yang mengandung *spam*/SARA.
*   **Moderasi Testimoni & Rating Kursus:**
    *   Siswa yang sudah mencapai progres tertentu (misal >80%) dapat memberikan *rating* bintang (1-5) dan ulasan teks untuk kursus *"Voicing The Mute"*.
    *   Admin dapat menyaring ulasan tersebut dan mengubah statusnya menjadi *Featured* (ditampilkan di *Landing Page* depan) atau *Hidden* (disembunyikan).
*   **Pengumuman Massal (Broadcast Notification):**
    *   Fitur bagi Admin untuk mengirim pesan pengumuman (masuk ke lonceng notifikasi siswa dan/atau email) ke seluruh siswa terdaftar (Contoh: *"Halo teman-teman! Kami baru saja menambahkan Game Interaktif baru di Bab 2, yuk coba mainkan!"*).

### Modul 6: Analitik Pembelajaran & Ekspor Data
Karena tidak ada transaksi uang, analitik berfokus pada **kualitas kurikulum dan retensi siswa**:
*   **Metrik Utama:** Total siswa terdaftar, Siswa Aktif Harian/Bulanan (DAU/MAU), Total Lulusan (penerima sertifikat), dan Rata-rata *Rating* Kursus.
*   **Funnel & Drop-off Analysis (Sangat Penting):** Menampilkan persentase siswa yang menyelesaikan setiap Bab dan Materi secara berurutan. Admin bisa langsung melihat di titik materi mana siswa paling banyak menyerah/berhenti belajar.
*   **Analitik Tingkat Kesulitan Game (Game Difficulty Metrics):** Menampilkan rata-rata skor dan rata-rata jumlah percobaan (*attempts*) dari seluruh siswa pada masing-masing Game AI. (Jika ada game yang rata-rata percobaannya sampai 10 kali baru lulus, Admin tahu bahwa game buatan AI tersebut terlalu sulit dan perlu direvisi).
*   **Ekspor Data (CSV/XLSX):** Admin dapat mengunduh data siswa, laporan nilai game, dan daftar penerima sertifikat ke dalam file CSV/Excel untuk keperluan laporan eksternal.

### Modul 7: Pengaturan Sistem & Audit Trail
*   **Konfigurasi AI (Groq Settings):**
    *   Tempat bagi Super Admin untuk mengganti **Groq API Key** jika kuota habis atau kunci bocor, tanpa perlu melakukan *re-deploy* kode Node.js.
    *   Pilihan *Dropdown* Model AI Groq (misal: beralih antara `llama-3.3-70b-versatile`, `llama3-70b-8192`, atau `mixtral-8x7b-32768`).
    *   Pengaturan *Temperature* AI (tingkat kreativitas kode, direkomendasikan `0.2` - `0.5` agar kode HTML stabil dan tidak *error*).
*   **Audit Trail (Log Aktivitas Admin):** Mencatat secara otomatis setiap tindakan krusial yang dilakukan di Dashboard Admin (Contoh: *"Admin Sarah mengubah kode HTML pada Lesson 3 (Game Tebak Isyarat) pada 24 Feb 2025, 14:20"*).

---

## 4. Arsitektur Teknis: Node.js, Groq API, & Protokol Pelaporan Game

Bagian ini adalah spesifikasi teknis wajib yang harus diimplementasikan di *backend* Node.js:

### A. Konstruksi "Hidden System Prompt" untuk Groq API
Saat Admin mengetikkan permintaan game di chat, Node.js akan mengambil data gambar (`assets`) dari materi tersebut, lalu menyusun *System Prompt* yang ketat sebelum dikirim ke Groq. 

**Isi System Prompt yang ditanam di Node.js:**
```text
Kamu adalah Senior HTML5 Educational Game Developer untuk kursus bahasa isyarat & komunikasi bernama "Voicing The Mute".
Tugasmu adalah membuat game edukasi interaktif berdasarkan permintaan Admin.

ATURAN TEKNIS WAJIB:
1. Buat game dalam format SINGLE-FILE HTML5 UTUH. Seluruh CSS harus berada di dalam tag <style> dan seluruh Javascript harus di dalam tag <script>.
2. JANGAN gunakan pembungkus markdown seperti ```html atau penjelasan teks apa pun di luar kode. Kembalikan HANYA teks kode HTML murni yang dimulai dengan <!DOCTYPE html> dan diakhiri dengan </html>.
3. Desain game harus responsif, menarik, ramah pengguna, dan tidak menggunakan library eksternal yang membutuhkan instalasi.

ASET GAMBAR YANG TERSEDIA:
Gunakan HANYA gambar-gambar berikut di dalam game sesuai instruksi Admin (Gunakan 'url' untuk atribut src pada tag <img>, dan gunakan informasi pada 'alt' untuk membuat soal serta memberikan penjelasan/feedback edukatif di dalam layar game ketika siswa menjawab benar atau salah):
{{INJECT_JSON_ASSETS_DI_SINI}}

ATURAN PELAPORAN SKOR KE SISTEM (SANGAT KRUSIAL):
Nilai kelulusan (passing score) untuk game ini adalah: {{INJECT_PASSING_SCORE}} dari skala 0-100.
Setiap kali permainan berakhir (baik siswa menang, kalah, atau selesai menjawab semua soal), selain menampilkan layar hasil & tombol "Main Lagi" di dalam game, kode Javascript-mu WAJIB mengeksekusi fungsi berikut untuk mengirim laporan ke sistem utama MOOC:

window.parent.postMessage({
  type: 'VTM_GAME_REPORT',
  score: skorAkhirSiswa, // Angka bulat 0 - 100
  is_passed: skorAkhirSiswa >= {{INJECT_PASSING_SCORE}}, // Boolean true atau false
  feedback_log: ringkasanDetailPerformaSiswa // String kalimat yang menjelaskan gambar/soal apa saja yang salah dijawab oleh siswa pada sesi ini
}, '*');
```

### B. Struktur Payload Node.js ke Groq API (Mendukung Revisi/Iterasi)
Agar Admin bisa meminta revisi game melalui chat, Node.js harus menyusun array `messages` seperti ini saat memanggil *endpoint* Groq (`groq.chat.completions.create`):

```javascript
const messages = [
  { role: "system", content: constructedSystemPrompt },
  // Jika ini adalah revisi (sudah ada kode HTML sebelumnya di database):
  { role: "user", content: "Ini adalah kode HTML game saat ini:\n" + currentHtmlCode },
  // Riwayat chat instruksi dari Admin:
  ...adminPromptHistory, 
  // Instruksi terbaru dari Admin:
  { role: "user", content: newAdminPromptInput }
];
```

### C. Arsitektur Keamanan & Penangkapan Laporan (Iframe & PostMessage)
1. **Rendering Aman:** Di halaman belajar siswa (maupun halaman *preview* Admin), string `raw_html_game` dari database dirender menggunakan atribut `srcdoc` di dalam elemen Iframe yang terisolasi:
   `<iframe srcdoc="{raw_html_game}" sandbox="allow-scripts" width="100%" height="600px"></iframe>`
2. **Penangkapan Sinyal di Halaman Utama:** Halaman utama MOOC memasang *listener* Javascript untuk menangkap laporan dari dalam Iframe game, lalu menyimpannya ke database Node.js:
   ```javascript
   window.addEventListener('message', async (event) => {
     if (event.data && event.data.type === 'VTM_GAME_REPORT') {
       // Kirim data (score, is_passed, feedback_log) ke API Node.js:
       await fetch('/api/student/save-game-report', {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({
           lesson_id: currentLessonId,
           score: event.data.score,
           is_passed: event.data.is_passed,
           feedback_log: event.data.feedback_log
         })
       });
     }
   });
   ```

---

## 5. Skema Database Lengkap (NoSQL / JSON Document Tree)

Berikut adalah cetak biru struktur database NoSQL (seperti Firebase RTDB, CouchDB, atau MongoDB) yang mencakup seluruh modul di atas tanpa menggunakan tabel:

```json
{
  "system_config": {
    "groq_settings": {
      "api_key_encrypted": "gsk_xxxxxxxxxxxx",
      "active_model": "llama-3.3-70b-versatile",
      "temperature": 0.3
    },
    "audit_logs": {
      "log_001": {
        "admin_id": "admin_1",
        "action": "UPDATE_GAME_CODE",
        "target": "lesson_102",
        "timestamp": "2025-02-24T10:00:00Z"
      }
    }
  },

  "course_voicing_the_mute": {
    "metadata": {
      "title": "Voicing The Mute",
      "subtitle": "Memahami Bahasa Isyarat dan Komunikasi Inklusif dari Dasar",
      "description": "<p>Kursus gratis ini dirancang untuk...</p>",
      "banner_url": "https://cdn.mooc.com/vtm/banner.webp",
      "trailer_video_url": "https://youtube.com/watch?v=xxxx",
      "seo": {
        "meta_title": "Belajar Bahasa Isyarat Gratis - Voicing The Mute",
        "meta_description": "Kursus interaktif dengan AI game...",
        "keywords": ["bahasa isyarat", "bisindo", "sibi", "inklusi"]
      },
      "status": "open",
      "graduation_rules": {
        "required_completion_percentage": 100,
        "minimum_average_score": 80
      },
      "updated_at": "2025-02-24T08:00:00Z"
    },

    "curriculum": {
      "module_1": {
        "title": "Bab 1: Pengenalan & Etika Berkomunikasi dengan Teman Tuli",
        "description": "Memahami dasar-dasar budaya Tuli sebelum masuk ke praktik isyarat.",
        "order": 1,
        "is_published": true,
        "lessons": {
          "lesson_101": {
            "title": "Selamat Datang & Cara Belajar di Kursus Ini",
            "type": "video",
            "order": 1,
            "estimated_minutes": 5,
            "is_published": true,
            "require_previous": false,
            "content": {
              "video_url": "https://youtube.com/watch?v=yyyy",
              "duration_seconds": 310,
              "transcript": "Halo semuanya, selamat datang di Voicing The Mute..."
            }
          },
          "lesson_102": {
            "title": "Game AI: Tebak Isyarat Sapaan Dasar",
            "type": "ai_game",
            "order": 2,
            "estimated_minutes": 10,
            "is_published": true,
            "require_previous": true,
            "content": {
              "passing_score": 80,
              "assets": [
                {
                  "name": "isyarat_halo",
                  "alt": "Tangan kanan diangkat setinggi kepala lalu digerakkan melambai ke kiri dan kanan, artinya menyapa Halo.",
                  "url": "https://cdn.mooc.com/vtm/assets/halo.webp"
                },
                {
                  "name": "isyarat_terima_kasih",
                  "alt": "Ujung jari tangan kanan menyentuh bibir/dagu lalu digerakkan maju ke arah lawan bicara, artinya Terima Kasih.",
                  "url": "https://cdn.mooc.com/vtm/assets/makasih.webp"
                },
                {
                  "name": "isyarat_maaf",
                  "alt": "Telapak tangan kanan mengepal diletakkan di depan dada lalu digerakkan memutar, artinya Meminta Maaf.",
                  "url": "https://cdn.mooc.com/vtm/assets/maaf.webp"
                }
              ],
              "prompt_history": [
                {
                  "role": "user",
                  "content": "Buatkan game kuis interaktif tebak gambar dari 3 aset di atas. Tampilkan gambarnya besar di tengah, lalu berikan 3 tombol pilihan arti isyaratnya. Jika siswa menjawab salah, tampilkan pop-up penjelasan menggunakan teks dari 'alt' gambar tersebut.",
                  "timestamp": "2025-02-24T09:15:00Z"
                },
                {
                  "role": "user",
                  "content": "Bagus! Sekarang tambahkan soal kedua di mana kebalikannya: tampilkan teks 'Bagaimana isyarat untuk meminta maaf?', dan pilihannya adalah 3 gambar tersebut.",
                  "timestamp": "2025-02-24T09:18:00Z"
                }
              ],
              "raw_html_game": "<!DOCTYPE html><html lang='id'><head><style>/* CSS buatan Groq */</style></head><body><!-- Elemen Game --><script>/* Logika Game & fungsi window.parent.postMessage buatan Groq */</script></body></html>"
            }
          }
        }
      }
    }
  },

  "users": {
    "user_student_001": {
      "name": "Rina Kartika",
      "email": "rina@email.com",
      "password_hash": "$2b$10$...",
      "role": "student",
      "account_status": "active",
      "joined_at": "2025-02-20T12:00:00Z",
      "last_active_at": "2025-02-24T11:30:00Z",
      "learning_progress": {
        "completed_lesson_ids": ["lesson_101", "lesson_102"],
        "overall_completion_percent": 100,
        "average_score": 95,
        "is_graduated": true,
        "certificate": {
          "certificate_id": "VTM-2025-0089",
          "issued_at": "2025-02-24T11:35:00Z",
          "is_revoked": false
        },
        "game_and_quiz_reports": {
          "lesson_102": {
            "is_passed": true,
            "highest_score": 95,
            "last_score": 95,
            "total_attempts": 2,
            "attempt_history": [
              {
                "attempt_number": 1,
                "score": 60,
                "is_passed": false,
                "played_at": "2025-02-24T11:20:00Z",
                "feedback_log": "Siswa berhasil pada isyarat_halo, namun 2 kali tertukar antara gambar isyarat_terima_kasih dan isyarat_maaf."
              },
              {
                "attempt_number": 2,
                "score": 95,
                "is_passed": true,
                "played_at": "2025-02-24T11:28:00Z",
                "feedback_log": "Sempurna! Siswa berhasil menebak seluruh arti gambar dan memilih gambar isyarat dengan tepat."
              }
            ]
          }
        }
      }
    }
  },

  "community_and_engagement": {
    "lesson_discussions": {
      "lesson_101": {
        "disc_001": {
          "user_id": "user_student_001",
          "user_name": "Rina Kartika",
          "question_text": "Kak, apakah di kursus ini kita menggunakan standar BISINDO atau SIBI?",
          "is_pinned": true,
          "created_at": "2025-02-21T09:00:00Z",
          "replies": [
            {
              "replier_id": "admin_1",
              "replier_name": "Tim Voicing The Mute",
              "is_admin": true,
              "reply_text": "Halo Rina! Fokus utama kita di kursus ini adalah BISINDO karena lebih umum digunakan oleh teman-teman Tuli dalam percakapan sehari-hari.",
              "created_at": "2025-02-21T10:15:00Z"
            }
          ]
        }
      }
    },
    "course_testimonials": {
      "testi_001": {
        "user_id": "user_student_001",
        "user_name": "Rina Kartika",
        "rating": 5,
        "review_text": "Belajarnya nggak ngebosenin sama sekali karena habis nonton video langsung diajak main game tebak gambar isyarat!",
        "status": "featured",
        "created_at": "2025-02-24T11:40:00Z"
      }
    },
    "broadcast_history": {
      "bcast_001": {
        "title": "Materi Baru Telah Hadir!",
        "message": "Kami baru saja merilis game interaktif baru di Bab 1. Yuk coba sekarang!",
        "sent_by": "admin_1",
        "sent_at": "2025-02-24T10:05:00Z"
      }
    }
  }
}
```

---

## 6. Kebutuhan Non-Fungsional (Keamanan, Performa & Integritas)

1. **Pencegahan XSS pada Kode Buatan AI (Krusial):**
   * Server Node.js maupun *frontend* **dilarang keras** menyuntikkan `raw_html_game` secara langsung ke dalam halaman utama. Penggunaan `<iframe sandbox="allow-scripts">` (tanpa `allow-same-origin`) adalah wajib agar kode Javascript yang dibuat oleh AI tidak memiliki akses ke `localStorage`, `document.cookie`, atau token login milik siswa maupun Admin.
2. **Validasi & Sanitasi Output Groq di Node.js:**
   * Terkadang LLM (meskipun sudah dilarang di *System Prompt*) masih membungkus kodenya dengan ````html ... ````. Sebelum disimpan ke database, Node.js harus menjalankan fungsi *Regex/String Cleaner* untuk menghapus teks sebelum `<!DOCTYPE html>` dan setelah `</html>`.
3. **Rate Limiting & Error Handling Groq API:**
   * Karena menggunakan Groq API *Free Tier* (yang memiliki batas *Requests Per Minute* dan *Tokens Per Minute*), *endpoint* Node.js untuk *generate game* harus dilindungi dengan *rate limiter* (misal: maksimal 3 *request* per menit per Admin) dan menangani *error* `429 Too Many Requests` dengan pesan yang jelas ke Admin.
4. **Optimasi Penyimpanan Database NoSQL:**
   * Karena satu kode game HTML5 bisa berukuran 5KB - 30KB berupa teks, pastikan saat mengambil daftar kurikulum untuk ditampilkan di *sidebar* navigasi siswa, Node.js melakukan **Projection / Partial Fetch** (hanya mengambil `title`, `type`, dan `order` tanpa ikut mengambil field `raw_html_game` dan `prompt_history`). Field `raw_html_game` hanya dipanggil saat siswa benar-benar membuka materi game tersebut.
5. **Keamanan Akun Admin:**
   * Semua rute API `/api/admin/*` di Node.js wajib melewati *Middleware* verifikasi token (JWT/Session) dan pengecekan `role` (RBAC).
   * Penghapusan data siswa atau materi wajib menggunakan mekanisme **Soft Delete** (menambahkan flag `"is_deleted": true`) agar riwayat analitik dan sertifikat yang sudah terbit tidak menjadi *error/broken reference*.