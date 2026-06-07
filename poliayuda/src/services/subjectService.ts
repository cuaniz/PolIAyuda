import { getAll, getOne } from '@/src/database/db';
import { Subject } from '@/src/data/models';

export async function getSubjectsBySemestre(semestre: number) {
  try {
    return await getAll<Subject>('SELECT * FROM subjects WHERE semestre = ? ORDER BY nombre', [semestre]);
  } catch {
    return [];
  }
}

export async function getSubjectById(id: string) {
  try {
    return await getOne<Subject>('SELECT * FROM subjects WHERE id = ?', [id]);
  } catch {
    return null;
  }
}
