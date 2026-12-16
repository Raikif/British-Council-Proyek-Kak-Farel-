'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import AdminLayout from '@/components/AdminLayout';
import { useToast } from '@/components/Toast';
import styles from './game-builder.module.css';

interface Asset {
  name: string;
  alt: string;
  url: string;
}

interface GameLesson {
  moduleId: string;
  moduleTitle: string;
  lessonId: string;
  title: string;
  assets: Asset[];
  raw_html_game: string;
  prompt_history: unknown[];
}

const ASSET_NAME_REGEX = /^[a-zA-Z0-9_-]+$/;

function getAssetErrors(assets: Asset[]) {
  const nameCounts = new Map<string, number>();
  for (const asset of assets) {
    const trimmed = asset.name.trim();
    if (trimmed) {
      nameCounts.set(trimmed, (nameCounts.get(trimmed) ?? 0) + 1);
    }
  }

  return assets.map((asset) => {
    const trimmedName = asset.name.trim();
    let nameError = '';
    if (!trimmedName) {
      nameError = 'Nama aset wajib diisi.';
    } else if (!ASSET_NAME_REGEX.test(trimmedName)) {
      nameError = 'Gunakan huruf, angka, tanda hubung (-), atau garis bawah (_) tanpa spasi.';
    } else if ((nameCounts.get(trimmedName) ?? 0) > 1) {
      nameError = 'Nama aset harus unik (tidak boleh sama dengan aset lain).';
    }

    const altError = asset.alt.trim() ? '' : 'Deskripsi gambar wajib diisi agar AI memahami isi gambar.';
    return { nameError, altError };
  });
}

export default function GameBuilderPage() {
  const [lessons, setLessons] = useState<GameLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [selected, setSelected] = useState<GameLesson | null>(null);

  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetsDirty, setAssetsDirty] = useState(false);
  const [showAssetValidation, setShowAssetValidation] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savingAssets, setSavingAssets] = useState(false);

  const [prompt, setPrompt] = useState('');

  const [currentHtml, setCurrentHtml] = useState('');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewKey, setPreviewKey] = useState(0);
  const [codeDirty, setCodeDirty] = useState(false);
  const [savingCode, setSavingCode] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useToast();

  const fetchLessons = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/curriculum?list=1');
      const data = await res.json();
      const curriculum: Record<string, any> = data.curriculum ?? {};
      const list: GameLesson[] = [];
      for (const [moduleId, m] of Object.entries(curriculum)) {
        const moduleLessons = (m as any).lessons ?? {};
        const moduleTitle = (m as any).title || 'Tanpa Bab';
        for (const [lessonId, l] of Object.entries(moduleLessons) as [string, any][]) {
          if (l.type === 'game' && !l.is_deleted) {
            list.push({
              moduleId,
              moduleTitle,
              lessonId,
              title: l.title,
              assets: (l.content?.assets ?? []).filter((a: any) => !a.is_deleted),
              raw_html_game: l.content?.raw_html_game ?? '',
              prompt_history: l.content?.prompt_history ?? [],
            });
          }
        }
      }
      setLessons(list);
    } catch {
      setLessons([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLessons();
  }, [fetchLessons]);

  async function selectLesson(l: GameLesson) {
    if (selected?.lessonId === l.lessonId && selected?.moduleId === l.moduleId) return;

    setSelected(l);
    setLoadingLesson(true);
    setShowAssetValidation(false);
    setAssetsDirty(false);
    setCodeDirty(false);

    try {
      // Load full lesson data (assets, HTML) since list API strips heavy fields
      const res = await fetch(`/api/curriculum/${l.moduleId}/${l.lessonId}`);
      const data = await res.json();
      if (data.lesson) {
        const content = data.lesson.content || {};
        const loadedAssets = (content.assets || []).filter((a: any) => !a.is_deleted);
        const loadedHtml = content.raw_html_game || '';
        setAssets(loadedAssets);
        setCurrentHtml(loadedHtml);
        setPreviewHtml(loadedHtml);
        setPreviewKey((k) => k + 1);
      } else {
        const fallbackAssets = (l.assets || []).filter((a: any) => !a.is_deleted);
        setAssets(fallbackAssets);
        setCurrentHtml(l.raw_html_game || '');
        setPreviewHtml(l.raw_html_game || '');
        setPreviewKey((k) => k + 1);
      }
    } catch {
      const fallbackAssets = (l.assets || []).filter((a: any) => !a.is_deleted);
      setAssets(fallbackAssets);
      setCurrentHtml(l.raw_html_game || '');
      setPreviewHtml(l.raw_html_game || '');
      setPreviewKey((k) => k + 1);
      showToast('error', 'Gagal memuat detail materi game. Menampilkan data cadangan.');
    } finally {
      setLoadingLesson(false);
    }
  }

  async function uploadImages(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;

    setUploading(true);
    try {
      const form = new FormData();
      files.forEach((f) => form.append('file', f));
      const res = await fetch('/api/assets/upload', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) {
        showToast('error', data.error || 'Gagal mengunggah gambar.');
        return;
      }
      const newAssets: Asset[] = (data.files ?? []).map((f: any) => ({
        name: f.name,
        alt: '',
        url: f.url,
      }));
      if (newAssets.length === 0) {
        showToast('error', 'Tidak ada gambar yang berhasil diunggah.');
        return;
      }
      setAssets((prev) => [...prev, ...newAssets]);
      setAssetsDirty(true);
      showToast('info', `${newAssets.length} gambar diunggah. Lengkapi nama dan deskripsi gambar, lalu klik Simpan Aset.`);
    } catch {
      showToast('error', 'Terjadi kesalahan saat mengunggah gambar.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function deleteAsset(index: number, assetName: string) {
    const label = assetName.trim() || `gambar #${index + 1}`;
    if (!confirm(`Hapus aset "${label}"?`)) return;
    const asset = assets[index];
    const filename = asset.url.split('/').pop();
    if (!filename) return;

    // Delete from Supabase Storage
    const res = await fetch(`/api/assets/${filename}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('error', 'Gagal menghapus aset dari penyimpanan.');
      return;
    }

    // Remove from lesson's assets array in database
    if (!selected) return;
    const updatedAssets = assets.filter((_, i) => i !== index);
    const res2 = await fetch(`/api/curriculum/${selected.moduleId}/${selected.lessonId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: { assets: updatedAssets } }),
    });

    if (res2.ok) {
      showToast('success', 'Aset dihapus.');
      setAssets(updatedAssets);
      setAssetsDirty(false);
    } else {
      showToast('error', 'Aset dihapus dari penyimpanan, tapi gagal memperbarui database.');
    }
  }

  function updateAssetField(index: number, field: 'name' | 'alt', value: string) {
    setAssets((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
    setAssetsDirty(true);
  }

  async function saveAssets() {
    if (!selected) return;
    const errors = getAssetErrors(assets);
    const hasError = errors.some((err) => err.nameError || err.altError);
    if (hasError) {
      setShowAssetValidation(true);
      showToast('error', 'Periksa kembali nama dan deskripsi aset yang ditandai.');
      return;
    }

    setSavingAssets(true);
    try {
      const cleanedAssets = assets.map((a) => ({
        ...a,
        name: a.name.trim(),
        alt: a.alt.trim(),
      }));
      const res = await fetch(`/api/curriculum/${selected.moduleId}/${selected.lessonId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: { assets: cleanedAssets } }),
      });
      if (res.ok) {
        setAssets(cleanedAssets);
        setAssetsDirty(false);
        setShowAssetValidation(false);
        showToast('success', 'Aset gambar disimpan.');
        fetchLessons();
      } else {
        showToast('error', 'Gagal menyimpan aset.');
      }
    } catch {
      showToast('error', 'Terjadi kesalahan saat menyimpan aset.');
    } finally {
      setSavingAssets(false);
    }
  }

  async function saveManualCode() {
    if (!selected) return;
    setSavingCode(true);
    try {
      const res = await fetch(`/api/curriculum/${selected.moduleId}/${selected.lessonId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: { raw_html_game: currentHtml } }),
      });
      if (res.ok) {
        setPreviewHtml(currentHtml);
        setPreviewKey((k) => k + 1);
        setCodeDirty(false);
        showToast('success', 'Kode game disimpan dan pratinjau diperbarui.');
      } else {
        showToast('error', 'Gagal menyimpan kode.');
      }
    } catch {
      showToast('error', 'Terjadi kesalahan saat menyimpan kode.');
    } finally {
      setSavingCode(false);
    }
  }

  function refreshPreview() {
    setPreviewHtml(currentHtml);
    setPreviewKey((k) => k + 1);
  }

  function buildMasterPrompt(): string {
    if (!selected) return '';
    const lesson = selected;
    const lessonAssets = assets.length > 0 ? assets : (lesson.assets || []);
    const passingScore = 80; // default passing score

    const assetsJson = JSON.stringify(lessonAssets, null, 2);

    // Design System Tokens (matching MOOC website CSS variables)
    const designTokens = `
DESIGN SYSTEM TOKENS (WAJIB DIGUNAKAN):
Gunakan HANYA token-token berikut untuk memastikan konsistensi visual dengan website MOOC "Voicing The Mute":

WARNA (Color Palette):
--bg-primary: #FFFFFF          /* Background luar halaman (putih polos) */
--bg-secondary: #FFFFFF        /* Background kartu/container dalam (putih polos) */
--bg-tertiary: #F5F5F5         /* Background hover, disabled, secondary panels */
--bg-hover: #F5F5F5            /* Background hover state */

--text-primary: #1A1A2E        /* Teks utama, heading */
--text-secondary: #4A4A68      /* Teks sekunder, deskripsi */
--text-muted: #8E8E9E          /* Teks placeholder, hint, meta */
--text-inverse: #FFFFFF        /* Teks pada background gelap */

--accent-primary: #2D6AFF      /* Primary brand color - tombol utama, link aktif */
--accent-primary-hover: #1A56E0 /* Hover primary */
--accent-primary-light: #E8F0FF /* Background primary light */

--accent-secondary: #00C9A7    /* Secondary accent - aksen kedua */
--accent-secondary-light: #E0FDF8 /* Background secondary light */
--accent-info: #00C9A7         /* Info color */

--accent-success: #137B79      /* Success - hijau tua */
--accent-success-light: #D9F9F8 /* Background success light */

--accent-warning: #B65718      /* Warning - orange */
--accent-warning-light: #FFF0E3 /* Background warning light */

--accent-error: #D82555        /* Error - merah */
--accent-error-light: #FFE2E9  /* Background error light */

--border-primary: #E0E0E0      /* Border utama */
--border-secondary: #D0D0D0    /* Border sekunder */
--border-focus: #2D6AFF        /* Border focus state */
--border-input: #E0E0E0        /* Border input */

SPACING:
--space-xs: 0.25rem   (4px)
--space-sm: 0.5rem    (8px)
--space-md: 1rem      (16px)
--space-lg: 1.5rem    (24px)
--space-xl: 2rem      (32px)
--space-2xl: 3rem     (48px)

BORDER RADIUS:
--radius-sm: 4px
--radius-md: 8px
--radius-lg: 12px
--radius-full: 9999px

SHADOWS:
--shadow-sm: 0 1px 2px rgba(37, 42, 52, 0.05)
--shadow-md: 0 4px 12px rgba(37, 42, 52, 0.08)
--shadow-lg: 0 8px 24px rgba(37, 42, 52, 0.12)

TYPOGRAPHY:
--font-sans: 'Inter', 'DM Sans', system-ui, sans-serif
--font-mono: 'JetBrains Mono', 'Fira Code', monospace
--text-xs: 0.75rem (12px)
--text-sm: 0.875rem (14px)
--text-base: 1rem (16px)
--text-lg: 1.125rem (18px)
--text-xl: 1.25rem (20px)
--text-2xl: 1.5rem (24px)
--text-3xl: 2rem (32px)

FONT WEIGHT:
--weight-normal: 400
--weight-medium: 500
--weight-semibold: 600
--weight-bold: 700

TRANSITIONS:
--transition-fast: 150ms ease
--transition-normal: 250ms ease

KOMPONEN STANDAR (WAJIB MENGIKUTI):
1. BUTTON PRIMARY:
   - Background: var(--accent-primary)
   - Color: var(--text-inverse)
   - Border: 1px solid var(--accent-primary)
   - Border-radius: var(--radius-md)
   - Padding: 0.65rem 1rem (min-height 42px)
   - Font: var(--weight-bold), var(--text-sm)
   - Hover: background var(--accent-primary-hover)

2. BUTTON SECONDARY:
   - Background: var(--bg-secondary)
   - Color: var(--text-secondary)
   - Border: 1px solid var(--border-primary)
   - Hover: border var(--accent-secondary), bg var(--accent-secondary-light)

3. BUTTON GHOST:
   - Background: transparent
   - Color: var(--accent-primary)
   - Border: 1px solid transparent
   - Hover: background var(--accent-primary-light)

4. INPUT/FORM:
   - Background: var(--bg-secondary)
   - Border: 1px solid var(--border-input)
   - Border-radius: var(--radius-md)
   - Padding: 0.65rem 0.85rem
   - Font: var(--text-base)
   - Focus: border var(--border-focus), box-shadow 0 0 0 3px var(--accent-primary-light)

5. CARD:
   - Background: var(--bg-secondary)
   - Border: 1px solid var(--border-primary)
   - Border-radius: var(--radius-lg)
   - Box-shadow: var(--shadow-sm)
   - Padding: var(--space-lg)

6. TYPOGRAPHY HIERARCHY:
   - H1: var(--text-3xl), var(--weight-bold), var(--text-primary)
   - H2: var(--text-2xl), var(--weight-bold), var(--text-primary)
   - H3: var(--text-xl), var(--weight-bold), var(--text-primary)
   - Body: var(--text-base), var(--weight-normal), var(--text-primary)
   - Small: var(--text-sm), var(--weight-normal), var(--text-secondary)
   - Muted: var(--text-sm), var(--weight-normal), var(--text-muted)

7. ICONS:
   - Gunakan SVG inline
   - Size: 16-24px
   - Color: inherit atau var(--text-muted)

8. LAYOUT:
    - Container max-width: 720px untuk game
    - Gap antar elemen: var(--space-md) atau var(--space-lg)
    - Padding card: var(--space-lg)

ACCESSIBILITY (WAJIB):
- Semantic HTML5 (header, main, section, button, label)
- Focus visible states (outline: 2px solid var(--border-focus), outline-offset: 2px)
- ARIA labels pada interactive elements
- Color contrast AA minimum
- Keyboard navigable (Tab order logis)
- Screen reader friendly (alt text, aria-live untuk announcements)

RESPONSIVE:
- Mobile-first
- Breakpoint tablet: 768px
- Breakpoint desktop: 1024px
- Touch target minimal 44x44px
`;

    return `Kamu adalah Senior HTML5 Educational Game Developer untuk kursus bahasa isyarat & komunikasi bernama "Voicing The Mute".
Tugasmu adalah membuat game edukasi interaktif berdasarkan permintaan Admin.

ATURAN TEKNIS WAJIB:
1. Buat game dalam format SINGLE-FILE HTML5 UTUH. Seluruh CSS harus berada di dalam tag <style> dan seluruh Javascript harus di dalam tag <script>.
2. JANGAN gunakan pembungkus markdown seperti \`\`\`html atau penjelasan teks apa pun di luar kode. Kembalikan HANYA teks kode HTML murni yang dimulai dengan <!DOCTYPE html> dan diakhiri dengan </html>.
3. Desain game harus RESPONSIF, MENARIK, RAMAH PENGGUNA, dan TIDAK menggunakan library eksternal yang membutuhkan instalasi.
4. GUNAKAN HANYA DESIGN SYSTEM TOKENS di atas. JANGAN gunakan warna hardcode, spacing hardcode, atau font hardcode.
5. JANGAN masukkan gambar dalam bentuk base64 (data:image/...). Gunakan HANYA atribut src yang menunjuk ke URL gambar aset yang tersedia di atas. Gunakan tag <img src="url_gambar_aset"> untuk menampilkan gambar.

${designTokens}

ASET GAMBAR YANG TERSEDIA:
Gunakan HANYA gambar-gambar berikut di dalam game sesuai instruksi Admin (Gunakan 'url' untuk atribut src pada tag <img>, dan gunakan informasi pada 'alt' untuk membuat soal serta memberikan penjelasan/feedback edukatif di dalam layar game ketika siswa menjawab benar atau salah):
${assetsJson}

ATURAN PELAPORAN SKOR KE SISTEM (SANGAT KRUSIAL):
Nilai kelulusan (passing score) untuk game ini adalah: ${passingScore} dari skala 0-100.
Setiap kali permainan berakhir (baik siswa menang, kalah, atau selesai menjawab semua soal), selain menampilkan layar hasil & tombol "Main Lagi" di dalam game, kode Javascript-mu WAJIB mengeksekusi fungsi berikut untuk mengirim laporan ke sistem utama MOOC:

window.parent.postMessage({
  type: 'VTM_GAME_REPORT',
  score: skorAkhirSiswa, // Angka bulat 0 - 100
  is_passed: skorAkhirSiswa >= ${passingScore}, // Boolean true atau false
  feedback_log: ringkasanDetailPerformaSiswa // String kalimat yang menjelaskan gambar/soal apa saja yang salah dijawab oleh siswa pada sesi ini
}, '*');

ATURAN AUTO-RESIZE IFRAME (WAJIB):
Game di-render di dalam iframe sandbox. Agar tinggi iframe menyesuaikan konten game secara otomatis (tanpa scroll internal), kode Javascript-mu WAJIB:
1. Saat game selesai dimuat (DOMContentLoaded) dan setiap kali ukuran konten berubah, kirim tinggi konten ke parent:
   window.parent.postMessage({ type: 'VTM_GAME_RESIZE', height: document.documentElement.scrollHeight }, '*');
2. Gunakan ResizeObserver atau setInterval untuk mendeteksi perubahan tinggi konten secara real-time.
3. Pastikan html, body { margin: 0; padding: 0; height: auto; min-height: 100%; overflow: hidden; } agar scrollHeight akurat dan TIDAK ada scrollbar di dalam game.
4. JANGAN buat elemen dengan overflow: scroll atau overflow: auto di dalam game. Semua konten harus muat dalam satu layar tanpa scroll internal.

---
INSTRUKSI ADMIN:
${prompt || '(Tulis instruksi game di bagian prompt di atas, lalu salin master prompt ini ke AI eksternal)'}`;
  }

  async function copyMasterPrompt() {
    if (!selected) {
      showToast('error', 'Pilih materi game terlebih dahulu.');
      return;
    }
    try {
      const masterPrompt = buildMasterPrompt();
      await navigator.clipboard.writeText(masterPrompt);
      showToast('success', 'Master prompt disalin. Tempel ke AI (ChatGPT, Claude, dll.).');
    } catch {
      showToast('error', 'Gagal menyalin master prompt.');
    }
  }

  async function copyPrompt() {
    if (!prompt.trim()) {
      showToast('info', 'Tulis instruksi game terlebih dahulu sebelum menyalin.');
      return;
    }
    try {
      await navigator.clipboard.writeText(prompt);
      showToast('success', 'Instruksi prompt disalin ke clipboard.');
    } catch {
      showToast('error', 'Gagal menyalin prompt.');
    }
  }

  async function pasteToEditor() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setCurrentHtml(text);
        setPreviewHtml(text);
        setPreviewKey((k) => k + 1);
        setCodeDirty(true);
        showToast('success', 'Kode ditempel ke editor. Klik Simpan Kode untuk menyimpan.');
      } else {
        showToast('info', 'Clipboard kosong.');
      }
    } catch {
      showToast('error', 'Gagal membaca clipboard. Izinkan akses clipboard di browser atau tempel manual (Ctrl+V).');
    }
  }

  const assetErrors = showAssetValidation ? getAssetErrors(assets) : [];

  if (loading) {
    return (
      <AdminLayout>
        <div className={styles.loading} role="status" aria-live="polite">
          Memuat daftar materi game...
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className={styles.gameBuilderPage}>
        <header className={styles.gameBuilderHeader}>
          <div>
            <p className={styles.gameBuilderEyebrow}>VOICING THE MUTE / ADMIN</p>
            <h1 className={styles.gameBuilderTitle}>Game Builder</h1>
            <p className={styles.gameBuilderSubtitle}>
              Siapkan aset gambar, buat instruksi untuk AI, lalu tempel dan uji kode HTML game.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Link className={styles.btnSecondary} href="/admin/curriculum">
              Kelola Kurikulum
            </Link>
          </div>
        </header>

        <div className={styles.layout}>
          <aside className={styles.sidebar} aria-label="Daftar materi game">
            <div className={styles.sidebarHeader}>
              <h2 className={styles.sidebarTitle}>Materi Game</h2>
              <span className={styles.sidebarCount}>{lessons.length} materi</span>
            </div>

            {lessons.length === 0 ? (
              <div className={styles.emptyState}>
                <p className={styles.emptyTitle}>Belum ada materi game</p>
                <p className={styles.emptyDesc}>
                  Tambahkan materi bertipe &ldquo;game&rdquo; di halaman Kurikulum terlebih dahulu.
                </p>
                <Link href="/admin/curriculum" className={styles.btnSecondary}>
                  Buka Kurikulum
                </Link>
              </div>
            ) : (
              <ul className={styles.lessonList}>
                {lessons.map((l) => {
                  const isActive =
                    selected?.lessonId === l.lessonId && selected?.moduleId === l.moduleId;
                  return (
                    <li key={`${l.moduleId}-${l.lessonId}`}>
                      <button
                        type="button"
                        onClick={() => selectLesson(l)}
                        className={`${styles.lessonItem} ${isActive ? styles.active : ''}`}
                        aria-current={isActive ? 'true' : undefined}
                      >
                        <span className={styles.lessonTitle}>{l.title}</span>
                        <span className={styles.lessonMeta}>{l.moduleTitle}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <div className={styles.workspace} aria-busy={loadingLesson}>
            {!selected ? (
              <section className={styles.placeholderSection} aria-labelledby="placeholder-heading">
                <h2 id="placeholder-heading" className={styles.placeholderTitle}>
                  Pilih materi game untuk mulai bekerja
                </h2>
                <p className={styles.placeholderCopy}>
                  Klik salah satu materi di panel sebelah kiri. Urutan pengerjaan di halaman ini:
                </p>
                <ol className={styles.workflowList}>
                  <li>
                    <strong>Unggah aset gambar</strong> lalu beri nama singkat dan deskripsi isi gambar.
                  </li>
                  <li>
                    <strong>Tulis aturan main</strong> dan salin Master Prompt untuk ditempel ke AI (ChatGPT, Claude, dll.).
                  </li>
                  <li>
                    <strong>Tempel kode HTML</strong> hasil dari AI, lalu klik simpan.
                  </li>
                  <li>
                    <strong>Uji game di Pratinjau</strong> untuk memastikan tampilannya sesuai sebelum diakses siswa.
                  </li>
                </ol>
              </section>
            ) : loadingLesson ? (
              <div className={styles.loadingCard} role="status" aria-live="polite">
                Memuat data untuk &ldquo;{selected.title}&rdquo;...
              </div>
            ) : (
              <>
                <div className={styles.selectedBar}>
                  <div>
                    <p className={styles.selectedModule}>{selected.moduleTitle}</p>
                    <h2 className={styles.selectedTitle}>{selected.title}</h2>
                  </div>
                  <p className={styles.selectedSummary}>
                    {assets.length} aset gambar &middot; {currentHtml.trim() ? 'Kode tersedia' : 'Belum ada kode'}
                  </p>
                </div>

                {/* Step 1: Assets */}
                <section className={styles.section} aria-labelledby="step-assets-heading">
                  <div className={styles.sectionHeader}>
                    <div>
                      <h3 id="step-assets-heading" className={styles.sectionTitle}>
                        <span className={styles.stepNum}>1</span>
                        Aset Gambar
                      </h3>
                      <p className={styles.sectionDescription}>
                        Unggah gambar untuk dipakai di game. Setiap gambar wajib memiliki nama singkat dan deskripsi.
                      </p>
                    </div>
                  </div>
                  <div className={styles.sectionContent}>
                    <div className={styles.uploadBar}>
                      <input
                        ref={fileInputRef}
                        id="asset-upload-input"
                        type="file"
                        multiple
                        accept="image/*"
                        onChange={uploadImages}
                        disabled={uploading}
                        className={styles.hiddenFileInput}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        className={styles.btnSecondary}
                      >
                        {uploading ? 'Mengunggah...' : 'Unggah Gambar'}
                      </button>
                      <div className={styles.uploadActions}>
                        {assetsDirty && (
                          <span className={styles.dirtyNotice} role="status">
                            Belum disimpan
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={saveAssets}
                          disabled={assets.length === 0 || savingAssets}
                          className={styles.btnPrimary}
                        >
                          {savingAssets ? 'Menyimpan...' : 'Simpan Aset'}
                        </button>
                      </div>
                    </div>

                    {assets.length === 0 ? (
                      <p className={styles.inlineEmpty}>
                        Belum ada gambar. Klik <strong>Unggah Gambar</strong> jika game membutuhkan gambar soal atau kartu.
                      </p>
                    ) : (
                      <div className={styles.assetGrid}>
                        {assets.map((a, i) => {
                          const err = assetErrors[i];
                          const nameInputId = `asset-name-${i}`;
                          const nameErrorId = `asset-name-error-${i}`;
                          const altInputId = `asset-alt-${i}`;
                          const altErrorId = `asset-alt-error-${i}`;

                          return (
                            <div key={`${a.url}-${i}`} className={styles.assetCard}>
                              <div className={styles.assetImageWrap}>
                                <img
                                  src={a.url}
                                  alt={a.alt || a.name || `Aset gambar ${i + 1}`}
                                  className={styles.assetImage}
                                />
                                <button
                                  type="button"
                                  onClick={() => deleteAsset(i, a.name)}
                                  className={styles.btnDeleteAsset}
                                  aria-label={`Hapus aset ${a.name || `gambar ${i + 1}`}`}
                                  title="Hapus aset"
                                >
                                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                    <path d="M4 4l8 8M12 4l-8 8" />
                                  </svg>
                                </button>
                              </div>

                              <div className={styles.field}>
                                <label htmlFor={nameInputId} className={styles.fieldLabel}>
                                  Nama aset
                                </label>
                                <input
                                  id={nameInputId}
                                  type="text"
                                  value={a.name}
                                  onChange={(e) => updateAssetField(i, 'name', e.target.value)}
                                  placeholder="contoh: isyarat_halo"
                                  className={`${styles.assetCardInput} ${err?.nameError ? styles.inputError : ''}`}
                                  aria-invalid={Boolean(err?.nameError)}
                                  aria-describedby={err?.nameError ? nameErrorId : undefined}
                                />
                                {err?.nameError && (
                                  <span id={nameErrorId} className={styles.errorText} role="alert">
                                    {err.nameError}
                                  </span>
                                )}
                              </div>

                              <div className={styles.field}>
                                <label htmlFor={altInputId} className={styles.fieldLabel}>
                                  Deskripsi gambar (alt)
                                </label>
                                <input
                                  id={altInputId}
                                  type="text"
                                  value={a.alt}
                                  onChange={(e) => updateAssetField(i, 'alt', e.target.value)}
                                  placeholder="contoh: Gestur tangan menyapa Halo"
                                  className={`${styles.assetCardInput} ${err?.altError ? styles.inputError : ''}`}
                                  aria-invalid={Boolean(err?.altError)}
                                  aria-describedby={err?.altError ? altErrorId : undefined}
                                />
                                {err?.altError && (
                                  <span id={altErrorId} className={styles.errorText} role="alert">
                                    {err.altError}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>

                {/* Step 2: Prompt */}
                <section className={styles.section} aria-labelledby="step-prompt-heading">
                  <div className={styles.sectionHeader}>
                    <div>
                      <h3 id="step-prompt-heading" className={styles.sectionTitle}>
                        <span className={styles.stepNum}>2</span>
                        Instruksi &amp; Master Prompt
                      </h3>
                      <p className={styles.sectionDescription}>
                        Jelaskan jenis game dan aturannya, lalu salin Master Prompt untuk ditempel ke AI.
                      </p>
                    </div>
                  </div>
                  <div className={styles.sectionContent}>
                    <div className={styles.field}>
                      <label htmlFor="game-prompt" className={styles.fieldLabel}>
                        Instruksi game untuk AI
                      </label>
                      <textarea
                        id="game-prompt"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        rows={5}
                        placeholder="Contoh: Buatkan game mencocokkan kartu dari aset gambar yang tersedia. Beri 3 nyawa dan waktu 60 detik."
                        className={styles.promptTextarea}
                        aria-describedby="game-prompt-hint"
                      />
                      <p id="game-prompt-hint" className={styles.fieldHint}>
                        <strong>Salin Master Prompt</strong> otomatis menyertakan aturan teknis, daftar aset gambar, dan format skor agar langsung siap ditempel ke ChatGPT atau Claude.
                      </p>
                    </div>

                    <div className={styles.sectionActions}>
                      <button
                        type="button"
                        onClick={copyPrompt}
                        disabled={!prompt.trim()}
                        className={styles.btnGhost}
                      >
                        Salin Instruksi Saja
                      </button>
                      <button
                        type="button"
                        onClick={copyMasterPrompt}
                        className={styles.btnPrimary}
                      >
                        Salin Master Prompt
                      </button>
                    </div>
                  </div>
                </section>

                {/* Step 3: HTML Code */}
                <section className={styles.section} aria-labelledby="step-code-heading">
                  <div className={styles.sectionHeader}>
                    <div>
                      <h3 id="step-code-heading" className={styles.sectionTitle}>
                        <span className={styles.stepNum}>3</span>
                        Kode HTML Game
                      </h3>
                      <p className={styles.sectionDescription}>
                        Tempel kode HTML tunggal hasil dari AI, lalu simpan untuk menerapkannya ke materi.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={pasteToEditor}
                      className={styles.btnGhost}
                    >
                      Tempel dari Clipboard
                    </button>
                  </div>
                  <div className={styles.sectionContent}>
                    <div className={styles.field}>
                      <label htmlFor="game-html-editor" className={styles.fieldLabel}>
                        Kode HTML
                      </label>
                      <textarea
                        id="game-html-editor"
                        value={currentHtml}
                        onChange={(e) => {
                          setCurrentHtml(e.target.value);
                          setCodeDirty(true);
                        }}
                        placeholder="<!DOCTYPE html>..."
                        className={styles.codeEditor}
                        spellCheck={false}
                        aria-describedby="game-html-hint"
                      />
                      <p id="game-html-hint" className={styles.fieldHint}>
                        Pastikan kode dimulai dari <code>&lt;!DOCTYPE html&gt;</code> tanpa pembungkus markdown.
                      </p>
                    </div>

                    <div className={styles.sectionActions}>
                      {codeDirty && (
                        <span className={styles.dirtyNotice} role="status">
                          Perubahan belum disimpan
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={refreshPreview}
                        disabled={!currentHtml.trim()}
                        className={styles.btnGhost}
                      >
                        Uji di Pratinjau
                      </button>
                      <button
                        type="button"
                        onClick={saveManualCode}
                        disabled={savingCode}
                        className={styles.btnPrimary}
                      >
                        {savingCode ? 'Menyimpan...' : 'Simpan Kode'}
                      </button>
                    </div>
                  </div>
                </section>

                {/* Step 4: Preview */}
                <section className={styles.previewSection} aria-labelledby="step-preview-heading">
                  <div className={styles.sectionHeader}>
                    <div>
                      <h3 id="step-preview-heading" className={styles.sectionTitle}>
                        <span className={styles.stepNum}>4</span>
                        Pratinjau Game
                      </h3>
                      <p className={styles.sectionDescription}>
                        Coba mainkan game di bawah ini untuk memeriksa tampilan dan alur soal.
                      </p>
                    </div>
                    {previewHtml.trim() && (
                      <button
                        type="button"
                        onClick={refreshPreview}
                        className={styles.btnGhost}
                      >
                        Muat Ulang
                      </button>
                    )}
                  </div>
                  {previewHtml.trim() ? (
                    <iframe
                      key={previewKey}
                      srcDoc={previewHtml}
                      sandbox="allow-scripts"
                      className={styles.previewFrame}
                      title={`Pratinjau game ${selected.title}`}
                    />
                  ) : (
                    <div className={styles.previewEmpty}>
                      <p className={styles.emptyTitle}>Pratinjau belum tersedia</p>
                      <p className={styles.emptyDesc}>
                        Tempel kode HTML pada langkah 3 lalu klik <strong>Uji di Pratinjau</strong> atau <strong>Simpan Kode</strong>.
                      </p>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
