import { getAll, getOne } from '@/src/database/db';
import { Topic } from '@/src/data/models';

export async function getTopicsBySubjectId(subjectId: string) {
  try {
    return await getAll<Topic>('SELECT * FROM topics WHERE subject_id = ? ORDER BY nombre', [subjectId]);
  } catch {
    return [];
  }
}

export async function getTopicById(id: string) {
  try {
    return await getOne<Topic>('SELECT * FROM topics WHERE id = ?', [id]);
  } catch {
    return null;
  }
}

export async function searchTopics(semestre: number, query: string) {
  try {
    const pattern = `%${query}%`;
    return await getAll<{ id: string; nombre: string; subjectNombre: string; subjectId: string }>(
      `SELECT t.id, t.nombre, s.nombre as subjectNombre, s.id as subjectId
       FROM topics t
       JOIN subjects s ON s.id = t.subject_id
       WHERE s.semestre = ? AND t.nombre LIKE ?
       ORDER BY t.nombre
       LIMIT 20`,
      [semestre, pattern]
    );
  } catch {
    return [];
  }
}
