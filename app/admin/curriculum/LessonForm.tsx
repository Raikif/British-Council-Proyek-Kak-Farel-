'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import { marked } from 'marked';
import RichTextEditor from './RichTextEditor';
import styles from './curriculum.module.css';

type LessonType = 'video' | 'article' | 'reading' | 'file' | 'standard_quiz' | 'game';

type QuestionType = 'multiple_choice' | 'short_answer';

type QuestionMediaType = 'none' | 'image' | 'video';

type QuestionMediaSource = 'url' | 'upload';

type LessonQuestion = {
  id: string;
  type: QuestionType;
  question: string;
  options: string[]; // For multiple_choice: option texts; For short_answer: acceptable answers
  correct_answer: number; // For multiple_choice: index of correct option; For short_answer: not used (use options as answers)
  explanation: string;
  // Media fields for questions
  media_type: QuestionMediaType;
  media_source: QuestionMediaSource;
  media_url: string;
  media_alt: string;
};

type LessonFormData = {
  title: string;
  type: LessonType;
  order: string;
  estimated_minutes: string;
  is_published: boolean;
  require_previous: boolean;
  content: {
    video_url: string;
    duration_seconds: string;
    transcript: string;
    body: string;
    file_url: string;
    file_name: string;
    file_size: string;
    passing_score: string;
    questions: LessonQuestion[];
  };
};

const emptyForm: LessonFormData = {
  title: '',
  type: 'article',
  order: '1',
  estimated_minutes: '0',
  is_published: true,
  require_previous: false,
  content: {
    video_url: '', duration_seconds: '0', transcript: '', body: '',
    file_url: '', file_name: '', file_size: '', passing_score: '80', questions: [],
  },
};

function generateId() {
  return `q_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

const defaultMultipleChoiceQuestion: LessonQuestion = {
  id: '',
  type: 'multiple_choice',
  question: '',
  options: ['', ''],
  correct_answer: 0,
  explanation: '',
  media_type: 'none',
  media_source: 'url',
  media_url: '',
  media_alt: '',
};

const defaultShortAnswerQuestion: LessonQuestion = {
  id: '',
  type: 'short_answer',
  question: '',
  options: [''], // Acceptable answers
  correct_answer: 0,
  explanation: '',
  media_type: 'none',
  media_source: 'url',
  media_url: '',
  media_alt: '',
};

interface LessonFormProps {
  moduleId: string;
  lessonId: string | null;
  initialData?: Partial<LessonFormData>;
  onSaved: () => void;
  onCancel: () => void;
}

export default function LessonForm({ moduleId, lessonId, initialData, onSaved, onCancel }: LessonFormProps) {
  const [form, setForm] = useState<LessonFormData>(emptyForm);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const { showToast } = useToast();
  const isEditing = !!lessonId;

  useEffect(() => {
    if (isEditing) {
      loadLesson();
    } else if (initialData) {
      setForm(prev => ({ ...prev, ...initialData, content: { ...prev.content, ...initialData.content } }));
    }
  }, [moduleId, lessonId, initialData, isEditing]);

  async function loadLesson() {
    setLoading(true);
    try {
      const response = await fetch(`/api/curriculum/${moduleId}/${lessonId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Materi tidak dapat dimuat');
      const lesson = data.lesson;
      const content = lesson.content ?? {};
      const questions = Array.isArray(content.questions) ? content.questions.map((q: any, i: number) => ({
        id: q.id || generateId(),
        type: (q.type === 'short_answer' ? 'short_answer' : 'multiple_choice') as QuestionType,
        question: q.question ?? q.text ?? '',
        options: Array.isArray(q.options) ? q.options.map((opt: any) => typeof opt === 'string' ? opt : opt.text ?? '') : [],
        correct_answer: Number(q.correct_answer ?? q.answer ?? 0),
        explanation: q.explanation ?? '',
        media_type: (q.media_type === 'image' || q.media_type === 'video' ? q.media_type : 'none') as QuestionMediaType,
        media_source: (q.media_source === 'upload' ? 'upload' : 'url') as QuestionMediaSource,
        media_url: q.media_url ?? '',
        media_alt: q.media_alt ?? '',
      })) : [];
      setForm({
        ...emptyForm,
        title: lesson.title ?? '',
        type: lesson.type ?? 'article',
        order: String(lesson.order ?? 1),
        estimated_minutes: String(lesson.estimated_minutes ?? 0),
        is_published: lesson.is_published !== false,
        require_previous: lesson.require_previous === true,
        content: {
          ...emptyForm.content,
          video_url: content.video_url ?? '',
          duration_seconds: String(content.duration_seconds ?? 0),
          transcript: content.transcript ?? '',
          body: content.body ?? '',
          file_url: content.file_url ?? '',
          file_name: content.file_name ?? '',
          file_size: content.file_size ?? '',
          passing_score: String(content.passing_score ?? 80),
          questions,
        },
      });
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'Materi tidak dapat dimuat');
    } finally {
      setLoading(false);
    }
  }

  async function uploadQuestionImage(file: File, questionIndex: number) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/assets/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mengunggah gambar');
    const url = (data.files?.[0]?.url) || data.url;
    if (!url) throw new Error('URL gambar tidak diterima dari server');
    updateQuestion(questionIndex, { media_type: 'image', media_source: 'upload', media_url: url });
    showToast('success', 'Gambar berhasil diunggah');
  }

  async function uploadLessonFile(file: File) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/assets/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mengunggah file');
    const uploaded = Array.isArray(data.files) ? data.files[0] : data;
    const url = uploaded?.url;
    if (!url) throw new Error('URL file tidak diterima dari server');
    updateContent('file_url', url);
    updateContent('file_name', uploaded.originalName || file.name);
    updateContent('file_size', `${Math.round(file.size / 1024)} KB`);
    showToast('success', 'File berhasil diunggah');
  }

  function updateContent(key: keyof LessonFormData['content'], value: string) {
    setForm(current => ({ ...current, content: { ...current.content, [key]: value } }));
  }

  function updateQuestion(index: number, patch: Partial<LessonQuestion>) {
    setForm(current => ({
      ...current,
      content: { ...current.content, questions: current.content.questions.map((question, itemIndex) => itemIndex === index ? { ...question, ...patch } : question) },
    }));
  }

  function addQuestion(type: QuestionType = 'multiple_choice') {
    const newQuestion = type === 'short_answer'
      ? { ...defaultShortAnswerQuestion, id: generateId() }
      : { ...defaultMultipleChoiceQuestion, id: generateId() };
    setForm(current => ({
      ...current,
      content: { ...current.content, questions: [...current.content.questions, newQuestion] },
    }));
  }

  function removeQuestion(index: number) {
    setForm(current => ({
      ...current,
      content: { ...current.content, questions: current.content.questions.filter((_, itemIndex) => itemIndex !== index) },
    }));
  }

  function addOption(questionIndex: number) {
    setForm(current => {
      const questions = [...current.content.questions];
      const question = questions[questionIndex];
      if (question.type === 'multiple_choice') {
        questions[questionIndex] = { ...question, options: [...question.options, ''] };
      }
      return { ...current, content: { ...current.content, questions } };
    });
  }

  function removeOption(questionIndex: number, optionIndex: number) {
    setForm(current => {
      const questions = [...current.content.questions];
      const question = questions[questionIndex];
      if (question.type === 'multiple_choice' && question.options.length > 2) {
        const newOptions = question.options.filter((_, i) => i !== optionIndex);
        // Adjust correct_answer if needed
        let correctAnswer = question.correct_answer;
        if (optionIndex < correctAnswer) correctAnswer--;
        if (correctAnswer >= newOptions.length) correctAnswer = newOptions.length - 1;
        questions[questionIndex] = { ...question, options: newOptions, correct_answer: correctAnswer };
      }
      return { ...current, content: { ...current.content, questions } };
    });
  }

  function updateOption(questionIndex: number, optionIndex: number, value: string) {
    setForm(current => {
      const questions = [...current.content.questions];
      const question = questions[questionIndex];
      if (question.type === 'multiple_choice' || question.type === 'short_answer') {
        const newOptions = [...question.options];
        newOptions[optionIndex] = value;
        questions[questionIndex] = { ...question, options: newOptions };
      }
      return { ...current, content: { ...current.content, questions } };
    });
  }

  function updateAnswer(questionIndex: number, value: string) {
    setForm(current => {
      const questions = [...current.content.questions];
      const question = questions[questionIndex];
      if (question.type === 'short_answer') {
        // For short answer, value is comma-separated answers
        const answers = value.split(',').map(a => a.trim()).filter(Boolean);
        questions[questionIndex] = { ...question, options: answers };
      } else {
        // For multiple choice, value is the correct answer index (1-based)
        const idx = Number(value) - 1;
        if (!isNaN(idx) && idx >= 0 && idx < question.options.length) {
          questions[questionIndex] = { ...question, correct_answer: idx };
        }
      }
      return { ...current, content: { ...current.content, questions } };
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);

    // Validate questions
    for (const question of form.content.questions) {
      if (!question.question.trim()) {
        showToast('error', 'Setiap pertanyaan harus memiliki teks.');
        setSaving(false);
        return;
      }
      if (question.type === 'multiple_choice') {
        const validOptions = question.options.filter(o => o.trim());
        if (validOptions.length < 2) {
          showToast('error', 'Pilihan ganda butuh minimal 2 pilihan valid.');
          setSaving(false);
          return;
        }
        if (question.correct_answer < 0 || question.correct_answer >= validOptions.length) {
          showToast('error', 'Jawaban benar harus dipilih dari pilihan yang valid.');
          setSaving(false);
          return;
        }
      } else if (question.type === 'short_answer') {
        if (question.options.length === 0) {
          showToast('error', 'Isian singkat butuh minimal 1 jawaban yang diterima.');
          setSaving(false);
          return;
        }
      }
    }

    const questions = form.content.questions.map(q => ({
      id: q.id,
      type: q.type,
      question: q.question,
      options: q.options.map(o => o.trim()).filter(Boolean),
      correct_answer: q.type === 'multiple_choice' ? q.correct_answer : 0,
      explanation: q.explanation,
      media_type: q.media_type,
      media_source: q.media_source,
      media_url: q.media_url,
      media_alt: q.media_alt,
    }));

    const content = form.type === 'standard_quiz'
      ? { questions, passing_score: Number(form.content.passing_score) }
      : form.type === 'video'
        ? { video_url: form.content.video_url, duration_seconds: Number(form.content.duration_seconds), transcript: form.content.transcript }
        : form.type === 'file'
          ? { file_url: form.content.file_url, file_name: form.content.file_name, file_size: form.content.file_size }
          : form.type === 'game'
            ? { passing_score: Number(form.content.passing_score) }
            : { body: form.content.body };

    try {
      const url = isEditing ? `/api/curriculum/${moduleId}/${lessonId}` : `/api/curriculum/${moduleId}/new`;
      const method = isEditing ? 'PUT' : 'POST';
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          type: form.type,
          order: Number(form.order),
          estimated_minutes: Number(form.estimated_minutes),
          is_published: form.is_published,
          require_previous: form.require_previous,
          content,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Materi tidak dapat disimpan');
      showToast('success', isEditing ? 'Materi diperbarui' : 'Materi ditambahkan');
      onSaved();
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'Materi tidak dapat disimpan');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className={styles.lessonFormOverlay} role="dialog" aria-modal="true" aria-labelledby="lesson-form-title">
        <div className={styles.lessonFormContainer}>
          <div className={styles.lessonFormHeader}>
            <h3 id="lesson-form-title" className={styles.lessonFormTitle}>{isEditing ? 'Edit Materi' : 'Tambah Materi'}</h3>
          </div>
          <div className={styles.loading}>Memuat materi...</div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.lessonFormOverlay} role="dialog" aria-modal="true" aria-labelledby="lesson-form-title" onClick={(e) => e.target === e.currentTarget && onCancel()}>
      <div className={styles.lessonFormContainer} onClick={(e) => e.stopPropagation()}>
        <div className={styles.lessonFormHeader}>
          <h3 id="lesson-form-title" className={styles.lessonFormTitle}>{isEditing ? 'Edit Materi' : 'Tambah Materi'}</h3>
          <button className={styles.lessonFormClose} onClick={onCancel} aria-label="Tutup form">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4 4l12 12M16 4l-12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <form onSubmit={save} className={styles.lessonForm}>
          <div className={styles.formField}>
            <label htmlFor="lesson-title" className={styles.fieldLabel}>Judul Materi <span className={styles.required}>*</span></label>
            <input
              id="lesson-title"
              type="text"
              className={styles.fieldInput}
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              required
              maxLength={160}
              placeholder="Contoh: Pengenalan Isyarat Sapaan Dasar"
              autoFocus
            />
          </div>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label htmlFor="lesson-type" className={styles.fieldLabel}>Jenis Materi <span className={styles.required}>*</span></label>
              <select
                id="lesson-type"
                className={styles.fieldSelect}
                value={form.type}
                onChange={(event) => setForm({ ...form, type: event.target.value as LessonType })}
              >
                <option value="video">Video</option>
                <option value="article">Artikel / Bacaan (Rich Text)</option>
                <option value="reading">Bacaan (Markdown)</option>
                <option value="file">File / Dokumen</option>
                <option value="standard_quiz">Kuis Standar</option>
                <option value="game">Game</option>
              </select>
            </div>
            <div className={styles.formField}>
              <label htmlFor="lesson-order" className={styles.fieldLabel}>Urutan <span className={styles.required}>*</span></label>
              <input
                id="lesson-order"
                type="number"
                min="1"
                className={styles.fieldInput}
                value={form.order}
                onChange={(event) => setForm({ ...form, order: event.target.value })}
              />
            </div>
            <div className={styles.formField}>
              <label htmlFor="lesson-estimated" className={styles.fieldLabel}>Estimasi (menit)</label>
              <input
                id="lesson-estimated"
                type="number"
                min="0"
                className={styles.fieldInput}
                value={form.estimated_minutes}
                onChange={(event) => setForm({ ...form, estimated_minutes: event.target.value })}
              />
            </div>
          </div>

          <div className={styles.formCheckboxes}>
            <label className={styles.checkboxLabel}>
              <input type="checkbox" checked={form.is_published} onChange={(event) => setForm({ ...form, is_published: event.target.checked })} />
              Terbitkan (tampil ke siswa)
            </label>
            <label className={styles.checkboxLabel}>
              <input type="checkbox" checked={form.require_previous} onChange={(event) => setForm({ ...form, require_previous: event.target.checked })} />
              Wajib menyelesaikan materi sebelumnya
            </label>
          </div>

          {/* Type-specific fields */}
          {form.type === 'video' && (
            <>
              <div className={styles.formField}>
                <label htmlFor="video-url" className={styles.fieldLabel}>URL Video <span className={styles.required}>*</span></label>
                <input
                  id="video-url"
                  type="url"
                  className={styles.fieldInput}
                  value={form.content.video_url}
                  onChange={(event) => updateContent('video_url', event.target.value)}
                  placeholder="https://youtube.com/watch?v=... atau URL video langsung"
                />
              </div>
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label htmlFor="video-duration" className={styles.fieldLabel}>Durasi (detik)</label>
                  <input
                    id="video-duration"
                    type="number"
                    min="0"
                    className={styles.fieldInput}
                    value={form.content.duration_seconds}
                    onChange={(event) => updateContent('duration_seconds', event.target.value)}
                  />
                </div>
              </div>
              <div className={styles.formField}>
                <label htmlFor="video-transcript" className={styles.fieldLabel}>Transkrip (untuk aksesibilitas)</label>
                <textarea
                  id="video-transcript"
                  className={styles.fieldTextarea}
                  rows={4}
                  value={form.content.transcript}
                  onChange={(event) => updateContent('transcript', event.target.value)}
                  placeholder="Teks transkrip video untuk siswa yang membutuhkan aksesibilitas..."
                />
              </div>
            </>
          )}

          {form.type === 'article' && (
            <div className={styles.formField}>
              <label htmlFor="article-body" className={styles.fieldLabel}>Isi Artikel <span className={styles.required}>*</span></label>
              <RichTextEditor
                value={form.content.body}
                onChange={(value) => updateContent('body', value)}
                placeholder="Tulis konten artikel di sini... (Ctrl+B: tebal, Ctrl+I: miring, Ctrl+U: garis bawah)"
              />
            </div>
          )}

          {form.type === 'reading' && (
            <div className={styles.formField}>
              <label htmlFor="reading-body" className={styles.fieldLabel}>Isi Bacaan (Markdown) <span className={styles.required}>*</span></label>
              <textarea
                id="reading-body"
                className={styles.fieldTextarea}
                rows={16}
                value={form.content.body}
                onChange={(event) => updateContent('body', event.target.value)}
                placeholder="Tulis konten bacaan menggunakan Markdown.

Contoh:
# Judul Bab

## Subjudul

Teks tebal dan miring.

- Daftar poin 1
- Daftar poin 2

Link: https://example.com

Kutipan penting"
              />
              <p className={styles.fieldHint}>Format yang didukung: judul (#), tebal, miring, daftar, link, kutipan, kode, dan garis horizontal. Konten akan ditampilkan otomatis dengan formatting yang rapi di kelas.</p>
            </div>
          )}

          {form.type === 'file' && (
            <>
              <div className={styles.formField}>
                <label htmlFor="file-url" className={styles.fieldLabel}>URL File <span className={styles.required}>*</span></label>
                <input
                  id="file-url"
                  type="url"
                  className={styles.fieldInput}
                  value={form.content.file_url}
                  onChange={(event) => updateContent('file_url', event.target.value)}
                  placeholder="https://example.com/file.pdf"
                />
              </div>
              <div className={styles.formField}>
                <label className={styles.fieldLabel}>Unggah File (PPT, PPTX, PDF)</label>
                <input
                  type="file"
                  accept=".ppt,.pptx,.pdf"
                  className={styles.fileInput}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) uploadLessonFile(file);
                  }}
                />
                {form.content.file_url && (
                  <div className={styles.filePreview}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                    <span>{form.content.file_name || 'File'} ({form.content.file_size || '?'})</span>
                  </div>
                )}
              </div>
              <div className={styles.formRow}>
                <div className={styles.formField}>
                  <label htmlFor="file-name" className={styles.fieldLabel}>Nama File</label>
                  <input
                    id="file-name"
                    type="text"
                    className={styles.fieldInput}
                    value={form.content.file_name}
                    onChange={(event) => updateContent('file_name', event.target.value)}
                    placeholder="Modul_Bab1.pdf"
                  />
                </div>
                <div className={styles.formField}>
                  <label htmlFor="file-size" className={styles.fieldLabel}>Ukuran File</label>
                  <input
                    id="file-size"
                    type="text"
                    className={styles.fieldInput}
                    value={form.content.file_size}
                    onChange={(event) => updateContent('file_size', event.target.value)}
                    placeholder="2.5 MB"
                  />
                </div>
              </div>
            </>
          )}

          {(form.type === 'standard_quiz' || form.type === 'game') && (
            <div className={styles.formField}>
              <label htmlFor="passing-score" className={styles.fieldLabel}>Passing Score (0-100) <span className={styles.required}>*</span></label>
              <input
                id="passing-score"
                type="number"
                min="0"
                max="100"
                className={styles.fieldInput}
                value={form.content.passing_score}
                onChange={(event) => updateContent('passing_score', event.target.value)}
              />
            </div>
          )}

          {form.type === 'standard_quiz' && (
            <div className={styles.questionsSection}>
              <div className={styles.questionsHeader}>
                <h4 className={styles.questionsTitle}>Pertanyaan Kuis</h4>
                <div className={styles.questionTypeButtons}>
                  <button type="button" className={`${styles.btnAddQuestion} ${styles.secondary}`} onClick={() => addQuestion('multiple_choice')}>
                    + Pilihan Ganda
                  </button>
                  <button type="button" className={`${styles.btnAddQuestion} ${styles.secondary}`} onClick={() => addQuestion('short_answer')}>
                    + Isian Singkat
                  </button>
                </div>
              </div>
              {form.content.questions.length === 0 && (
                <p className={styles.emptyQuestions}>Belum ada pertanyaan. Klik "Pilihan Ganda" atau "Isian Singkat" untuk memulai.</p>
              )}
              {form.content.questions.map((question, index) => (
                <fieldset key={question.id} className={styles.questionCard}>
                  <div className={styles.questionCardHeader}>
                    <legend className={styles.questionLegend}>
                      <span className={styles.questionTypeBadge}>
                        {question.type === 'short_answer' ? 'Isian Singkat' : 'Pilihan Ganda'}
                      </span>
                      Pertanyaan {index + 1}
                    </legend>
                    <div className={styles.questionTypeSelector}>
                      <label className={styles.typeSelectorLabel}>
                        <select
                          value={question.type}
                          onChange={(e) => updateQuestion(index, { type: e.target.value as QuestionType })}
                          className={styles.typeSelector}
                        >
                          <option value="multiple_choice">Pilihan Ganda</option>
                          <option value="short_answer">Isian Singkat</option>
                        </select>
                      </label>
                    </div>
                  </div>
                  <div className={styles.formField}>
                    <label className={styles.visuallyHidden} htmlFor={`q-${question.id}-question`}>Teks Pertanyaan</label>
                    <input
                      id={`q-${question.id}-question`}
                      type="text"
                      className={styles.fieldInput}
                      value={question.question}
                      onChange={(event) => updateQuestion(index, { question: event.target.value })}
                      placeholder="Tulis pertanyaan di sini..."
                    />
                  </div>

                  <div className={styles.formField}>
                    <label htmlFor={`q-${question.id}-media-type`} className={styles.fieldLabel}>Media Pendukung</label>
                    <select
                      id={`q-${question.id}-media-type`}
                      className={styles.fieldSelect}
                      value={question.media_type}
                      onChange={(event) => updateQuestion(index, { media_type: event.target.value as QuestionMediaType })}
                    >
                      <option value="none">Tidak ada media</option>
                      <option value="image">Gambar (URL)</option>
                      <option value="video">Video (URL)</option>
                    </select>
                  </div>

                  {question.media_type === 'image' && (
                    <>
                      <div className={styles.formField}>
                        <label htmlFor={`q-${question.id}-media-type`} className={styles.fieldLabel}>Sumber Gambar</label>
                        <select
                          id={`q-${question.id}-media-source`}
                          className={styles.fieldSelect}
                          value={question.media_source || 'url'}
                          onChange={(event) => updateQuestion(index, { media_source: event.target.value as QuestionMediaSource })}
                        >
                          <option value="url">URL Gambar</option>
                          <option value="upload">Unggah File</option>
                        </select>
                      </div>

                      {question.media_source === 'url' && (
                        <>
                          <div className={styles.formField}>
                            <label htmlFor={`q-${question.id}-media-url`} className={styles.fieldLabel}>URL Gambar <span className={styles.required}>*</span></label>
                            <input
                              id={`q-${question.id}-media-url`}
                              type="url"
                              className={styles.fieldInput}
                              value={question.media_url}
                              onChange={(event) => updateQuestion(index, { media_url: event.target.value })}
                              placeholder="https://example.com/image.jpg"
                            />
                          </div>
                          <div className={styles.formField}>
                            <label htmlFor={`q-${question.id}-media-alt`} className={styles.fieldLabel}>Alt Text Gambar <span className={styles.required}>*</span></label>
                            <input
                              id={`q-${question.id}-media-alt`}
                              type="text"
                              className={styles.fieldInput}
                              value={question.media_alt}
                              onChange={(event) => updateQuestion(index, { media_alt: event.target.value })}
                              placeholder="Deskripsi gambar untuk aksesibilitas"
                            />
                          </div>
                        </>
                      )}

                      {question.media_source === 'upload' && (
                        <div className={styles.formField}>
                          <label className={styles.fieldLabel}>Unggah Gambar <span className={styles.required}>*</span></label>
                          <input
                            type="file"
                            accept="image/*"
                            className={styles.fileInput}
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) uploadQuestionImage(file, index);
                            }}
                          />
                          {question.media_url && (
                            <div style={{ marginTop: '0.5rem' }}>
                              <img src={question.media_url} alt={question.media_alt || ''} style={{ maxWidth: '200px', borderRadius: '4px', border: '1px solid var(--border-primary)' }} />
                              <p style={{ marginTop: '0.25rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>Gambar sudah diunggah</p>
                            </div>
                          )}
                          <div className={styles.formField}>
                            <label htmlFor={`q-${question.id}-media-alt`} className={styles.fieldLabel}>Alt Text Gambar <span className={styles.required}>*</span></label>
                            <input
                              id={`q-${question.id}-media-alt`}
                              type="text"
                              className={styles.fieldInput}
                              value={question.media_alt}
                              onChange={(event) => updateQuestion(index, { media_alt: event.target.value })}
                              placeholder="Deskripsi gambar untuk aksesibilitas"
                            />
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {question.media_type === 'video' && (
                    <div className={styles.formField}>
                      <label htmlFor={`q-${question.id}-media-url`} className={styles.fieldLabel}>URL Video <span className={styles.required}>*</span></label>
                      <input
                        id={`q-${question.id}-media-url`}
                        type="url"
                        className={styles.fieldInput}
                        value={question.media_url}
                        onChange={(event) => updateQuestion(index, { media_url: event.target.value })}
                        placeholder="https://youtube.com/watch?v=... atau URL video langsung"
                      />
                    </div>
                  )}

                  {question.type === 'multiple_choice' && (
                    <div className={styles.optionsSection}>
                      <div className={styles.optionsHeader}>
                        <span className={styles.optionsLabel}>Pilihan Jawaban</span>
                        <button type="button" className={styles.btnAddOption} onClick={() => addOption(index)} disabled={question.options.length >= 6}>
                          + Tambah Pilihan
                        </button>
                      </div>
                      {question.options.map((option, optIndex) => (
                        <div key={`${question.id}-opt-${optIndex}`} className={styles.optionRow}>
                          <input
                            type="radio"
                            name={`q-${question.id}-correct`}
                            checked={question.correct_answer === optIndex}
                            onChange={() => updateQuestion(index, { correct_answer: optIndex })}
                            className={styles.optionRadio}
                          />
                          <input
                            type="text"
                            className={styles.optionInput}
                            value={option}
                            onChange={(e) => updateOption(index, optIndex, e.target.value)}
                            placeholder={`Pilihan ${String.fromCharCode(65 + optIndex)}`}
                          />
                          {question.options.length > 2 && (
                            <button
                              type="button"
                              className={styles.btnRemoveOption}
                              onClick={() => removeOption(index, optIndex)}
                              aria-label="Hapus pilihan"
                            >
                              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path d="M4 4l8 8M12 4l-8 8" />
                              </svg>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {question.type === 'short_answer' && (
                    <div className={styles.answersSection}>
                      <div className={styles.answersHeader}>
                        <span className={styles.answersLabel}>Jawaban yang Diterima (pisahkan dengan koma)</span>
                      </div>
                      <textarea
                        className={styles.answersTextarea}
                        rows={3}
                        value={question.options.join(', ')}
                        onChange={(e) => updateAnswer(index, e.target.value)}
                        placeholder="Contoh: Jakarta, jakarta, DKI Jakarta, Ibukota Indonesia"
                      />
                      <p className={styles.answersHint}>Siswa akan dinilai benar jika jawabannya cocok dengan salah satu jawaban di atas (tidak case-sensitive).</p>
                    </div>
                  )}

                  <div className={styles.formField}>
                    <label className={styles.visuallyHidden} htmlFor={`q-${question.id}-explanation`}>Penjelasan</label>
                    <input
                      id={`q-${question.id}-explanation`}
                      type="text"
                      className={styles.fieldInput}
                      value={question.explanation}
                      onChange={(event) => updateQuestion(index, { explanation: event.target.value })}
                      placeholder="Penjelasan jawaban (opsional)..."
                    />
                  </div>
                  <button type="button" className={styles.btnRemoveQuestion} onClick={() => removeQuestion(index)}>
                    Hapus Pertanyaan
                  </button>
                </fieldset>
              ))}
            </div>
          )}

          {message && (
            <div className={`${styles.formMessage} ${message.type === 'success' ? styles.formMessageSuccess : styles.formMessageError}`} role="alert">
              {message.text}
            </div>
          )}

          <div className={styles.formActions}>
            <button type="button" className={styles.btnSecondary} onClick={onCancel} disabled={saving}>
              Batal
            </button>
            <button type="submit" className={styles.btnPrimary} disabled={saving}>
              {saving ? 'Menyimpan...' : (isEditing ? 'Simpan Perubahan' : 'Tambah Materi')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}