import type { SQLiteDatabase } from 'expo-sqlite';
import { withTransaction } from '@/src/database/db';

type BootstrapSubject = {
  local_id: string;
  nombre: string;
  semestre: number;
};

type BootstrapTopic = {
  local_id: string;
  subject_local_id: string;
  nombre: string;
  contenido_local: string;
  ejemplo_local: string;
  errores_comunes: string;
  guia_emergencia: string;
};

type BootstrapTeacherAssignment = {
  local_id: string;
  teacher_local_id: string;
  numero_empleado: string;
  teacher_nombre: string;
  subject_local_id: string;
  semestre: number;
  grupo: string;
  turno: string;
};

let activeCatalogSync: Promise<void> | null = null;

function getBootstrapUrl() {
  const explicit = process.env.EXPO_PUBLIC_POLIAYUDA_BOOTSTRAP_URL?.trim();
  if (explicit) return explicit;

  const askUrl = process.env.EXPO_PUBLIC_POLIAYUDA_ASK_URL?.trim();
  if (!askUrl) return null;

  const parsed = new URL(askUrl);
  parsed.pathname = parsed.pathname.replace(/\/ask$/, '/bootstrap');
  return parsed.toString();
}

function placeholders(values: unknown[]) {
  return values.map(() => '?').join(', ');
}

async function clearRuntimeData(db: SQLiteDatabase) {
  await db.runAsync('DELETE FROM feedback');
  await db.runAsync('DELETE FROM question_topics');
  await db.runAsync('DELETE FROM question_subjects');
  await db.runAsync('DELETE FROM question_students');
  await db.runAsync('DELETE FROM question_answers');
  await db.runAsync('DELETE FROM questions');
  await db.runAsync('DELETE FROM sync_queue');
  await db.runAsync('DELETE FROM sync_mappings');
}

export async function syncCatalogForStudent(boleta: string) {
  const trimmedBoleta = boleta.trim();
  if (!trimmedBoleta) return;

  if (activeCatalogSync) return activeCatalogSync;

  activeCatalogSync = syncCatalogForStudentInner(trimmedBoleta).finally(() => {
    activeCatalogSync = null;
  });

  return activeCatalogSync;
}

async function syncCatalogForStudentInner(boleta: string) {
  const bootstrapUrl = getBootstrapUrl();
  if (!bootstrapUrl) return;

  const url = new URL(bootstrapUrl);
  url.searchParams.set('boleta', boleta);

  const response = await fetch(url.toString());
  if (!response.ok) return;

  const payload = (await response.json()) as {
    subjects?: BootstrapSubject[];
    topics?: BootstrapTopic[];
    teacher_assignments?: BootstrapTeacherAssignment[];
  };

  const subjects = payload.subjects ?? [];
  const topics = payload.topics ?? [];
  const assignments = payload.teacher_assignments ?? [];

  const subjectIds = subjects.map((subject) => subject.local_id);
  const topicIds = topics.map((topic) => topic.local_id);
  const assignmentIds = assignments.map((assignment) => assignment.local_id);
  const semesters = Array.from(new Set(subjects.map((subject) => subject.semestre)));

  await withTransaction(async (db) => {
    await clearRuntimeData(db);

    if (semesters.length > 0 && subjectIds.length > 0) {
      await db.runAsync(
        `DELETE FROM question_subjects
         WHERE subject_id IN (
           SELECT id FROM subjects
           WHERE semestre IN (${placeholders(semesters)})
             AND id NOT IN (${placeholders(subjectIds)})
         )`,
        [...semesters, ...subjectIds]
      );

      await db.runAsync(
        `DELETE FROM question_topics
         WHERE topic_id IN (
           SELECT t.id
           FROM topics t
           JOIN subjects s ON s.id = t.subject_id
           WHERE s.semestre IN (${placeholders(semesters)})
             AND t.id NOT IN (${placeholders(topicIds)})
         )`,
        [...semesters, ...topicIds]
      );

      await db.runAsync(
        `DELETE FROM teacher_assignments
         WHERE subject_id IN (
           SELECT id FROM subjects
           WHERE semestre IN (${placeholders(semesters)})
             AND id NOT IN (${placeholders(subjectIds)})
         )`,
        [...semesters, ...subjectIds]
      );

      await db.runAsync(
        `DELETE FROM topics
         WHERE subject_id IN (SELECT id FROM subjects WHERE semestre IN (${placeholders(semesters)}))
           AND id NOT IN (${placeholders(topicIds)})`,
        [...semesters, ...topicIds]
      );

      await db.runAsync(
        `DELETE FROM subjects
         WHERE semestre IN (${placeholders(semesters)})
           AND id NOT IN (${placeholders(subjectIds)})`,
        [...semesters, ...subjectIds]
      );
    }

    if (assignmentIds.length > 0) {
      const firstAssignment = assignments[0];
      await db.runAsync(
        `DELETE FROM teacher_assignments
         WHERE semestre = ?
           AND grupo = ?
           AND turno = ?
           AND id NOT IN (${placeholders(assignmentIds)})`,
        [firstAssignment.semestre, firstAssignment.grupo, firstAssignment.turno, ...assignmentIds]
      );
    }

    for (const subject of subjects) {
      await db.runAsync(
        `INSERT INTO subjects (id, nombre, semestre)
         VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           nombre = excluded.nombre,
           semestre = excluded.semestre`,
        [subject.local_id, subject.nombre, subject.semestre]
      );
    }

    for (const topic of topics) {
      await db.runAsync(
        `INSERT INTO topics (id, subject_id, nombre, contenido_local, ejemplo_local, errores_comunes, guia_emergencia)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           subject_id = excluded.subject_id,
           nombre = excluded.nombre,
           contenido_local = excluded.contenido_local,
           ejemplo_local = excluded.ejemplo_local,
           errores_comunes = excluded.errores_comunes,
           guia_emergencia = excluded.guia_emergencia`,
        [
          topic.local_id,
          topic.subject_local_id,
          topic.nombre,
          topic.contenido_local,
          topic.ejemplo_local,
          topic.errores_comunes,
          topic.guia_emergencia,
        ]
      );
    }

    for (const assignment of assignments) {
      await db.runAsync(
        `INSERT INTO teachers (id, numero_empleado, nombre, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           numero_empleado = excluded.numero_empleado,
           nombre = excluded.nombre`,
        [assignment.teacher_local_id, assignment.numero_empleado, assignment.teacher_nombre, new Date().toISOString()]
      );

      await db.runAsync(
        `INSERT INTO teacher_assignments (id, teacher_id, subject_id, semestre, grupo, turno)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           teacher_id = excluded.teacher_id,
           subject_id = excluded.subject_id,
           semestre = excluded.semestre,
           grupo = excluded.grupo,
           turno = excluded.turno`,
        [
          assignment.local_id,
          assignment.teacher_local_id,
          assignment.subject_local_id,
          assignment.semestre,
          assignment.grupo,
          assignment.turno,
        ]
      );
    }
  });
}
