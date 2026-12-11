type LessonRef = { moduleId: string; lessonId: string };

export function getPublishedLessons(curriculum: Record<string, any>): LessonRef[] {
  return Object.entries(curriculum ?? {})
    .filter(([, module]) => module.is_published !== false && module.is_deleted !== true)
    .sort((left, right) => Number(left[1].order ?? 0) - Number(right[1].order ?? 0))
    .flatMap(([moduleId, module]) => Object.entries(module.lessons ?? {})
      .filter(([, lesson]) => (lesson as any).is_published !== false && (lesson as any).is_deleted !== true)
      .sort((left, right) => Number((left[1] as any).order ?? 0) - Number((right[1] as any).order ?? 0))
      .map(([lessonId]) => ({ moduleId, lessonId })));
}

export function getPreviousLessonId(curriculum: Record<string, any>, moduleId: string, lessonId: string) {
  const lessons = getPublishedLessons(curriculum);
  const currentIndex = lessons.findIndex((lesson) => lesson.moduleId === moduleId && lesson.lessonId === lessonId);
  return currentIndex > 0 ? lessons[currentIndex - 1].lessonId : null;
}
