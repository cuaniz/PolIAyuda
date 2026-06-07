import { getAll, getOne } from '@/src/database/db';
import { Student, Subject } from '@/src/data/models';

export async function loginByBoleta(boleta: string) {
  try {
    return await getOne<Student>('SELECT * FROM students WHERE boleta = ?', [boleta]);
  } catch {
    return null;
  }
}

export async function getStudentById(id: string) {
  try {
    return await getOne<Student>('SELECT * FROM students WHERE id = ?', [id]);
  } catch {
    return null;
  }
}

export async function getSubjectsForStudent(studentId: string) {
  try {
    return await getAll<Subject>(
      `SELECT s.*
       FROM subjects s
       JOIN students st ON st.semestre = s.semestre
       WHERE st.id = ?
       ORDER BY s.nombre`,
      [studentId]
    );
  } catch {
    return [];
  }
}
