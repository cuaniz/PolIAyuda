import { PEDEFES_SOURCES } from '@/src/data/pedefes/sources';
import { getOne, withTransaction } from '@/src/database/db';

const now = () => new Date().toISOString();

type Area =
  | 'matematicas'
  | 'ciencias'
  | 'comunicacion'
  | 'sociales_humanidades'
  | 'tecnologia'
  | 'desarrollo_personal';

function getAreaForSubject(subjectId: string): Area {
  if (subjectId.includes('algebra') || subjectId.includes('geometria_trigonometria')) return 'matematicas';
  if (subjectId.includes('biologia')) return 'ciencias';
  if (subjectId.includes('expresion_oral_escrita')) return 'comunicacion';
  if (subjectId.includes('computacion_basica')) return 'tecnologia';
  if (subjectId.includes('desarrollo_personal') || subjectId.includes('orientacion_juvenil_profesional')) {
    return 'desarrollo_personal';
  }
  return 'sociales_humanidades';
}

export async function seedDatabase(options?: { force?: boolean }) {
  const force = options?.force ?? false;
  const count = await getOne<{ total: number }>('SELECT COUNT(*) as total FROM students');
  if (!force && (count?.total ?? 0) > 0) return;

  await withTransaction(async (db) => {
    await db.execAsync(`
      DELETE FROM question_topics;
      DELETE FROM question_subjects;
      DELETE FROM question_students;
      DELETE FROM question_answers;
      DELETE FROM feedback;
      DELETE FROM sync_queue;
      DELETE FROM faq_topics;
      DELETE FROM faq_subjects;
      DELETE FROM faq;
      DELETE FROM teacher_assignments;
      DELETE FROM teachers;
      DELETE FROM questions;
      DELETE FROM topics;
      DELETE FROM subjects;
      DELETE FROM students;
    `);

    for (let i = 1; i <= 10; i += 1) {
      const semester = i <= 5 ? 1 : 2;
      await db.runAsync(
        'INSERT INTO students (id, boleta, nombre, semestre, grupo, turno, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [`s${i}`, `20240${1000 + i}`, `Estudiante ${i}`, semester, semester === 1 ? '1IM1' : '2IM7', i % 2 === 0 ? 'Vespertino' : 'Matutino', now()]
      );
    }

    const teachers = [
      { id: 't1', numeroEmpleado: 'IPN-7001', nombre: 'Profa. Mariana Ríos' },
      { id: 't2', numeroEmpleado: 'IPN-7002', nombre: 'Prof. Luis Ortega' },
      { id: 't3', numeroEmpleado: 'IPN-7003', nombre: 'Profa. Diana Solís' },
      { id: 't4', numeroEmpleado: 'IPN-7004', nombre: 'Prof. Carlos Vega' },
      { id: 't5', numeroEmpleado: 'IPN-7005', nombre: 'Profa. Ana Méndez' },
    ];

    for (const teacher of teachers) {
      await db.runAsync('INSERT INTO teachers (id, numero_empleado, nombre, created_at) VALUES (?, ?, ?, ?)', [
        teacher.id,
        teacher.numeroEmpleado,
        teacher.nombre,
        now(),
      ]);
    }

    for (const source of PEDEFES_SOURCES) {
      await db.runAsync('INSERT INTO subjects (id, nombre, semestre) VALUES (?, ?, ?)', [
        source.id,
        source.nombre,
        source.semestre,
      ]);

      for (const [index, topic] of source.data.topics.entries()) {
        const topicId = `${source.id}_top_${index + 1}`;
        await db.runAsync(
          'INSERT INTO topics (id, subject_id, nombre, contenido_local, ejemplo_local, errores_comunes, guia_emergencia) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            topicId,
            source.id,
            topic.nombre,
            topic.contenido_local,
            topic.ejemplo_local,
            topic.errores_comunes,
            topic.guia_emergencia,
          ]
        );
      }
    }

    const teacherProfiles: { id: string; areas: Area[] }[] = [
      { id: 't1', areas: ['matematicas', 'ciencias'] },
      { id: 't2', areas: ['tecnologia', 'comunicacion'] },
      { id: 't3', areas: ['sociales_humanidades', 'comunicacion'] },
      { id: 't4', areas: ['desarrollo_personal', 'sociales_humanidades'] },
      { id: 't5', areas: ['ciencias', 'tecnologia', 'desarrollo_personal'] },
    ];

    const assignmentByTeacher = new Map<string, Set<string>>();
    for (const profile of teacherProfiles) assignmentByTeacher.set(profile.id, new Set<string>());

    for (const source of PEDEFES_SOURCES) {
      const area = getAreaForSubject(source.id);
      const eligible = teacherProfiles.filter((profile) => profile.areas.includes(area));
      const chosen = eligible.sort((a, b) => {
        const countA = assignmentByTeacher.get(a.id)?.size ?? 0;
        const countB = assignmentByTeacher.get(b.id)?.size ?? 0;
        if (countA !== countB) return countA - countB;
        return a.id.localeCompare(b.id);
      })[0];

      assignmentByTeacher.get(chosen.id)?.add(source.id);
    }

    for (const profile of teacherProfiles) {
      const current = assignmentByTeacher.get(profile.id);
      if (!current) continue;
      if (current.size >= 2) continue;

      const additionalSubjects = PEDEFES_SOURCES.filter(
        (source) => profile.areas.includes(getAreaForSubject(source.id)) && !current.has(source.id)
      );
      for (const source of additionalSubjects) {
        current.add(source.id);
        if (current.size >= 2) break;
      }
    }

    for (const profile of teacherProfiles) {
      const assignedSubjects = Array.from(assignmentByTeacher.get(profile.id) ?? []);
      let idx = 0;
      for (const subjectId of assignedSubjects) {
        const source = PEDEFES_SOURCES.find((item) => item.id === subjectId);
        if (!source) continue;
        const grupo = source.semestre === 1 ? '1IM1' : '2IM7';
        const turno = idx % 2 === 0 ? 'Matutino' : 'Vespertino';
        await db.runAsync(
          'INSERT INTO teacher_assignments (id, teacher_id, subject_id, semestre, grupo, turno) VALUES (?, ?, ?, ?, ?, ?)',
          [`ta_${profile.id}_${source.id}`, profile.id, source.id, source.semestre, grupo, turno]
        );
        idx += 1;
      }
    }
  });

}
