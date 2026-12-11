'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import AdminLayout from '@/components/AdminLayout';
import LessonForm from './LessonForm';
import { useToast } from '@/components/Toast';
import styles from './curriculum.module.css';

type LessonType = 'video' | 'article' | 'file' | 'standard_quiz' | 'game';

interface Lesson {
  id: string;
  title: string;
  type: LessonType;
  order: number;
  estimated_minutes: number;
  is_published: boolean;
  require_previous: boolean;
}

interface Module {
  id: string;
  title: string;
  description: string;
  order: number;
  is_published: boolean;
  lessons: Lesson[];
}

export default function CurriculumPage() {
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonFormData, setLessonFormData] = useState<{ moduleId: string; lessonId: string | null; initialData?: any } | null>(null);
  const [moduleForm, setModuleForm] = useState<{ title: string; description: string } | null>(null);
  const [closingModuleId, setClosingModuleId] = useState<string | null>(null);
  
  // Drag and drop state
  const [draggedModuleId, setDraggedModuleId] = useState<string | null>(null);
  const [draggedLesson, setDraggedLesson] = useState<{ lessonId: string; moduleId: string } | null>(null);
  const [dragOverModuleId, setDragOverModuleId] = useState<string | null>(null);
  const [dragOverLesson, setDragOverLesson] = useState<{ lessonId: string; moduleId: string } | null>(null);
  
  const { showToast } = useToast();

  // Helper to get next available order (smallest unused positive integer)
  const getNextOrder = useCallback((items: { order: number }[]) => {
    const orders = items.map(i => i.order).sort((a, b) => a - b);
    for (let i = 1; i <= orders.length + 1; i++) {
      if (!orders.includes(i)) return i;
    }
    return orders.length + 1;
  }, []);

  const fetchCurriculum = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/curriculum?list=1');
      const data = await res.json();
      const curriculum = data.curriculum ?? {};
      const arr = Object.entries(curriculum).map(([id, m]: [string, any]) => ({
        id,
        ...m,
        lessons: Object.entries(m.lessons ?? {})
          .filter(([, l]: [string, any]) => !l.is_deleted)
          .map(([lid, l]: [string, any]) => ({ id: lid, ...l })),
      })).sort((a, b) => a.order - b.order);
      setModules(arr);
    } catch {
      setModules([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCurriculum(); }, [fetchCurriculum]);

  async function addModule() {
    const title = window.prompt('Judul bab baru:');
    if (!title) return;
    const nextOrder = getNextOrder(modules);
    const res = await fetch('/api/curriculum', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, description: '', order: nextOrder, is_published: true }) });
    if (res.ok) { showToast('success', 'Bab ditambahkan'); fetchCurriculum(); } else showToast('error', 'Gagal menambah bab');
  }

  function startEditModule(module: Module) {
    setEditingModuleId(module.id);
    setModuleForm({ title: module.title, description: module.description });
    setActiveModuleId(module.id);
  }

  async function saveModule(moduleId: string) {
    if (!moduleForm) return;
    const res = await fetch('/api/curriculum', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ moduleId, title: moduleForm.title, description: moduleForm.description }) });
    if (res.ok) { showToast('success', 'Bab diperbarui'); setEditingModuleId(null); setModuleForm(null); fetchCurriculum(); setActiveModuleId(null); } else { showToast('error', 'Gagal mengubah bab'); fetchCurriculum(); }
  }

  function cancelEditModule() {
    setEditingModuleId(null);
    setModuleForm(null);
    setActiveModuleId(null);
  }

  function closeModule(moduleId: string) {
    setClosingModuleId(moduleId);
    setTimeout(() => {
      setActiveModuleId(null);
      setClosingModuleId(null);
    }, 150);
  }

  async function updateModule(moduleId: string, field: string, value: any) {
    const res = await fetch('/api/curriculum', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ moduleId, [field]: value }) });
    if (!res.ok) { showToast('error', 'Gagal mengubah bab'); fetchCurriculum(); }
  }

  async function deleteModule(moduleId: string) {
    if (!window.confirm('Hapus bab ini dan seluruh materi di dalamnya?')) return;
    const res = await fetch(`/api/curriculum?moduleId=${moduleId}`, { method: 'DELETE' });
    if (res.ok) { showToast('success', 'Bab dihapus'); fetchCurriculum(); setActiveModuleId(null); } else showToast('error', 'Gagal menghapus bab');
  }

  // Drag and drop handlers for modules
  function handleModuleDragStart(e: React.DragEvent, moduleId: string) {
    if (editingModuleId) return; // Don't allow drag when editing
    setDraggedModuleId(moduleId);
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleModuleDragOver(e: React.DragEvent, targetModuleId: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverModuleId(targetModuleId);
  }

  function handleModuleDragLeave() {
    setDragOverModuleId(null);
  }

  function handleModuleDrop(e: React.DragEvent, targetModuleId: string) {
    e.preventDefault();
    if (!draggedModuleId || draggedModuleId === targetModuleId) return;
    
    const draggedIndex = modules.findIndex(m => m.id === draggedModuleId);
    const targetIndex = modules.findIndex(m => m.id === targetModuleId);
    if (draggedIndex === -1 || targetIndex === -1) return;

    const newModules = [...modules];
    const [removed] = newModules.splice(draggedIndex, 1);
    newModules.splice(targetIndex, 0, removed);
    
    // Reorder
    newModules.forEach((m, i) => { m.order = i + 1; });
    setModules(newModules);
    setDraggedModuleId(null);
    setDragOverModuleId(null);

    // Save to API
    saveModuleOrders(newModules);
  }

  async function saveModuleOrders(modulesToSave: Module[]) {
    try {
      for (const m of modulesToSave) {
        await fetch('/api/curriculum', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ moduleId: m.id, order: m.order })
        });
      }
      showToast('success', 'Urutan bab diperbarui');
    } catch {
      showToast('error', 'Gagal menyimpan urutan');
      fetchCurriculum();
    }
  }

  // Drag and drop handlers for lessons
  function handleLessonDragStart(e: React.DragEvent, lessonId: string, moduleId: string) {
    if (editingLessonId || editingModuleId === moduleId) return; // Don't allow drag when editing
    setDraggedLesson({ lessonId, moduleId });
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleLessonDragOver(e: React.DragEvent, targetLessonId: string, moduleId: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverLesson({ lessonId: targetLessonId, moduleId });
  }

  function handleLessonDragLeave() {
    setDragOverLesson(null);
  }

  function handleLessonDrop(e: React.DragEvent, targetLessonId: string, moduleId: string) {
    e.preventDefault();
    if (!draggedLesson || draggedLesson.lessonId === targetLessonId || draggedLesson.moduleId !== moduleId) return;
    
    const module = modules.find(m => m.id === moduleId);
    if (!module) return;

    const lessons = [...module.lessons].sort((a, b) => a.order - b.order);
    const draggedIndex = lessons.findIndex(l => l.id === draggedLesson.lessonId);
    const targetIndex = lessons.findIndex(l => l.id === targetLessonId);
    if (draggedIndex === -1 || targetIndex === -1) return;

    const newLessons = [...lessons];
    const [removed] = newLessons.splice(draggedIndex, 1);
    newLessons.splice(targetIndex, 0, removed);
    
    // Reorder
    newLessons.forEach((l, i) => { l.order = i + 1; });
    
    setModules(modules.map(m => m.id === moduleId ? { ...m, lessons: newLessons } : m));
    setDraggedLesson(null);
    setDragOverLesson(null);

    // Save to API
    saveLessonOrders(moduleId, newLessons);
  }

  async function saveLessonOrders(moduleId: string, lessons: Lesson[]) {
    try {
      for (const l of lessons) {
        await fetch(`/api/curriculum/${moduleId}/${l.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order: l.order })
        });
      }
      showToast('success', 'Urutan materi diperbarui');
    } catch {
      showToast('error', 'Gagal menyimpan urutan');
      fetchCurriculum();
    }
  }

  const activeModule = modules.find((m) => m.id === activeModuleId);

  function openLessonForm(moduleId: string, lessonId: string | null = null) {
    setLessonFormData({ moduleId, lessonId, initialData: undefined });
  }

  function closeLessonForm() {
    setLessonFormData(null);
  }

  function handleLessonSaved() {
    closeLessonForm();
    fetchCurriculum();
  }

  async function updateLesson(lessonId: string, field: string, value: any) {
    if (!activeModuleId) return;
    const res = await fetch(`/api/curriculum/${activeModuleId}/${lessonId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ [field]: value }),
    });
    if (!res.ok) { showToast('error', 'Gagal mengubah materi'); fetchCurriculum(); }
  }

  async function deleteLesson(lessonId: string) {
    if (!activeModuleId) return;
    if (!window.confirm('Hapus materi ini?')) return;
    const res = await fetch(`/api/curriculum/${activeModuleId}/${lessonId}`, { method: 'DELETE' });
    if (res.ok) { showToast('success', 'Materi dihapus'); fetchCurriculum(); } else showToast('error', 'Gagal menghapus materi');
  }

  if (loading) {
    return (
      <AdminLayout>
        <div className={styles.loading}>Memuat kurikulum...</div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className={styles.curriculumPage}>
        <header className={styles.curriculumHeader}>
          <div>
            <p className={styles.curriculumEyebrow}>VOICING THE MUTE / ADMIN</p>
            <h1 className={styles.curriculumTitle}>Kurikulum Kursus</h1>
            <p className={styles.curriculumSubtitle}>Kelola bab, materi, dan urutan pembelajaran. Seret untuk mengubah urutan.</p>
          </div>
          <div className={styles.headerActions}>
            <button className={styles.btnPrimary} onClick={addModule}>+ Tambah Bab</button>
            <Link className={styles.btnSecondary} href="/admin/metadata">Edit Info Kursus</Link>
            <Link className={styles.btnSecondary} href="/admin/game-builder">Kelola Game</Link>
          </div>
        </header>

        {modules.length === 0 && (
          <div className={styles.emptyState}>
            <svg className={styles.emptyStateIcon} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
            <p className={styles.emptyStateTitle}>Belum ada bab kurikulum</p>
            <p>Mulai dengan menambahkan struktur materi untuk kursus ini.</p>
          </div>
        )}

        <div className={styles.moduleList} role="list" aria-label="Daftar bab kurikulum">
          {modules.map((module) => (
            <section key={module.id} className={styles.section} draggable={!editingModuleId}
              onDragStart={(e) => handleModuleDragStart(e, module.id)}
              onDragOver={(e) => handleModuleDragOver(e, module.id)}
              onDragLeave={handleModuleDragLeave}
              onDrop={(e) => handleModuleDrop(e, module.id)}
            >
              {editingModuleId === module.id ? (
                <div className={styles.moduleEditForm}>
                  <div className={styles.moduleInfo}>
                    <input
                      type="text"
                      className={styles.moduleTitleInput}
                      value={moduleForm?.title}
                      onChange={(e) => setModuleForm({ ...moduleForm!, title: e.target.value })}
                      placeholder="Judul bab"
                      autoFocus
                    />
                    <input
                      type="text"
                      className={styles.moduleDescriptionInput}
                      value={moduleForm?.description}
                      onChange={(e) => setModuleForm({ ...moduleForm!, description: e.target.value })}
                      placeholder="Deskripsi singkat"
                    />
                  </div>
                  <div className={styles.moduleActions}>
                    <button className={styles.btnPrimary} onClick={() => saveModule(module.id)}>Simpan</button>
                    <button className={styles.btnGhost} onClick={cancelEditModule}>Batal</button>
                  </div>
                </div>
              ) : (
                <div className={styles.moduleHeader} onClick={() => activeModuleId === module.id ? closeModule(module.id) : setActiveModuleId(module.id)}>
                  <span className={styles.moduleIndex}>{module.order}</span>
                  <div className={styles.moduleInfo}>
                    <strong>{module.title || 'Tanpa judul'}</strong>
                    <span>{module.description || 'Tanpa deskripsi'}</span>
                  </div>
                  <label className={styles.moduleStatus}>
                    <input
                      type="checkbox"
                      checked={module.is_published}
                      onChange={(e) => { e.stopPropagation(); updateModule(module.id, 'is_published', e.target.checked); }}
                    />
                    Publik
                  </label>
                  <div className={styles.moduleActions}>
                    <button className={styles.btnEdit} onClick={(e) => { e.stopPropagation(); startEditModule(module); }}>Edit</button>
                    <button className={styles.btnDelete} onClick={(e) => { e.stopPropagation(); deleteModule(module.id); }}>Hapus</button>
                  </div>
                </div>
              )}

              {activeModuleId === module.id && (
                <div className={`${styles.moduleContent} ${closingModuleId === module.id ? styles.closing : ''}`}>
                  <div className={styles.moduleContentHeader}>
                    <h3 className={styles.moduleContentTitle}>Materi dalam bab (seret untuk mengubah urutan)</h3>
                    <button className={styles.btnPrimary} onClick={() => openLessonForm(module.id)}>+ Tambah Materi</button>
                  </div>
                  <ul className={styles.lessonList} role="list" aria-label="Daftar materi">
                    {module.lessons
                      .slice()
                      .sort((a, b) => a.order - b.order)
                      .map((lesson) => (
                        <li key={lesson.id} className={styles.lessonItem} draggable={!editingLessonId && editingModuleId !== module.id}
                          onDragStart={(e) => handleLessonDragStart(e, lesson.id, module.id)}
                          onDragOver={(e) => handleLessonDragOver(e, lesson.id, module.id)}
                          onDragLeave={handleLessonDragLeave}
                          onDrop={(e) => handleLessonDrop(e, lesson.id, module.id)}
                        >
                          <span className={`${styles.lessonIndex} ${lesson.type === 'game' ? styles.lessonIndexGame : styles.lessonIndexDefault}`}>
                            {lesson.order}
                          </span>
                          <div className={styles.lessonInfo}>
                            <strong>{lesson.title || 'Tanpa judul'}</strong>
                            <span className={styles.lessonType}>{lesson.type}</span>
                          </div>
                          <label className={styles.lessonRequirePrevious}>
                            <input
                              type="checkbox"
                              checked={lesson.require_previous}
                              onChange={(e) => updateLesson(lesson.id, 'require_previous', e.target.checked)}
                            />
                            Prasyarat
                          </label>
                          <div className={styles.lessonActions}>
                            <button
                              className={styles.btnEdit}
                              onClick={(e) => { e.stopPropagation(); openLessonForm(module.id, lesson.id); }}
                            >
                              Edit
                            </button>
                            <button className={styles.btnDelete} onClick={(e) => { e.stopPropagation(); deleteLesson(lesson.id); }}>Hapus</button>
                          </div>
                        </li>
                      ))}
                  </ul>
                  {lessonFormData && lessonFormData.moduleId === module.id && (
                    <LessonForm
                      moduleId={module.id}
                      lessonId={lessonFormData.lessonId}
                      initialData={lessonFormData.initialData}
                      onSaved={handleLessonSaved}
                      onCancel={closeLessonForm}
                    />
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
