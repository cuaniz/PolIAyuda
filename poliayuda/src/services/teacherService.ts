import { getAll, getOne } from '@/src/database/db';
import { Teacher } from '@/src/data/models';

export async function loginByNumeroEmpleado(numeroEmpleado: string) {
  try {
    return await getOne<Teacher>('SELECT * FROM teachers WHERE numero_empleado = ?', [numeroEmpleado]);
  } catch {
    return null;
  }
}

export async function getTeacherDashboardSummary(teacherId: string) {
  const rows = await getOne<{
    dudas: number;
    sinInternet: number;
    compBaja: number;
    temasCriticos: number;
  }>(
    `SELECT
      COUNT(DISTINCT q.id) as dudas,
      SUM(CASE WHEN qs.tipo_respuesta = 'offline' THEN 1 ELSE 0 END) as sinInternet,
      SUM(CASE WHEN f.estado_comprension = 'no_entendio' THEN 1 ELSE 0 END) as compBaja,
      COUNT(DISTINCT CASE WHEN f.estado_comprension = 'no_entendio' THEN t.id END) as temasCriticos
     FROM teacher_assignments ta
      JOIN question_subjects qsub ON qsub.subject_id = ta.subject_id
      JOIN questions q ON q.id = qsub.question_id
      JOIN question_students qs ON qs.question_id = q.id
      JOIN students st ON st.id = qs.student_id AND st.semestre = ta.semestre AND st.grupo = ta.grupo AND st.turno = ta.turno
      JOIN question_topics qt ON qt.question_id = q.id
      JOIN topics t ON t.id = qt.topic_id
     LEFT JOIN feedback f ON f.question_id = q.id AND f.student_id = qs.student_id
     WHERE ta.teacher_id = ?`,
    [teacherId]
  );

  return {
    dudasRecibidas: rows?.dudas ?? 0,
    usoSinInternet: rows?.sinInternet ?? 0,
    comprensionBaja: rows?.compBaja ?? 0,
    temasCriticos: rows?.temasCriticos ?? 0,
  };
}

export async function getTeacherCriticalTopics(teacherId: string) {
  return getAll<{
    topicId: string;
    topicNombre: string;
    materia: string;
    dudas: number;
    estado: 'Bajo control' | 'Requiere repaso' | 'Prioridad alta';
    recomendacion: string;
  }>(
    `SELECT
      t.id as topicId,
      t.nombre as topicNombre,
      s.nombre as materia,
      COUNT(q.id) as dudas,
      CASE
        WHEN COUNT(q.id) >= 5 THEN 'Prioridad alta'
        WHEN COUNT(q.id) >= 3 THEN 'Requiere repaso'
        ELSE 'Bajo control'
      END as estado,
      'Conviene repasar este tema al inicio de la siguiente clase.' as recomendacion
     FROM teacher_assignments ta
      JOIN subjects s ON s.id = ta.subject_id
      JOIN question_subjects qsub ON qsub.subject_id = s.id
      JOIN questions q ON q.id = qsub.question_id
      JOIN question_students qs ON qs.question_id = q.id
      JOIN students st ON st.id = qs.student_id AND st.semestre = ta.semestre AND st.grupo = ta.grupo AND st.turno = ta.turno
      JOIN question_topics qt ON qt.question_id = q.id
     JOIN topics t ON t.id = qt.topic_id
     WHERE ta.teacher_id = ?
     GROUP BY t.id, t.nombre, s.nombre
     ORDER BY dudas DESC
     LIMIT 8`,
    [teacherId]
  );
}

export async function getTeacherStudentsNeedingFollowUp(teacherId: string) {
  return getAll<{
    studentId: string;
    nombre: string;
    grupo: string;
    materiaId: string;
    materia: string;
    ultimoEstado: string;
    totalDudas: number;
  }>(
    `SELECT
      st.id as studentId,
      st.nombre,
      st.grupo,
      s.id as materiaId,
      s.nombre as materia,
      CASE
        WHEN MAX(CASE WHEN f.estado_comprension = 'no_entendio' THEN 3 WHEN f.estado_comprension = 'parcial' THEN 2 WHEN f.estado_comprension = 'entendio' THEN 1 ELSE 0 END) = 3 THEN 'no_entendio'
        WHEN MAX(CASE WHEN f.estado_comprension = 'no_entendio' THEN 3 WHEN f.estado_comprension = 'parcial' THEN 2 WHEN f.estado_comprension = 'entendio' THEN 1 ELSE 0 END) = 2 THEN 'parcial'
        ELSE 'entendio'
      END as ultimoEstado,
      COUNT(DISTINCT q.id) as totalDudas
     FROM teacher_assignments ta
      JOIN subjects s ON s.id = ta.subject_id
      JOIN question_subjects qsub ON qsub.subject_id = s.id
      JOIN questions q ON q.id = qsub.question_id
      JOIN question_students qs ON qs.question_id = qsub.question_id
      JOIN students st ON st.id = qs.student_id AND st.semestre = ta.semestre AND st.grupo = ta.grupo AND st.turno = ta.turno
      LEFT JOIN feedback f ON f.question_id = qs.question_id AND f.student_id = st.id
      WHERE ta.teacher_id = ?
      GROUP BY st.id, st.nombre, st.grupo, s.id, s.nombre
      ORDER BY CASE ultimoEstado WHEN 'no_entendio' THEN 0 WHEN 'parcial' THEN 1 ELSE 2 END, MAX(q.created_at) DESC, st.nombre
      LIMIT 10`,
    [teacherId]
  );
}

export async function getTeacherAssignmentProgress(teacherId: string, assignmentId: string) {
  const summary = await getOne<{
    materia: string;
    semestre: number;
    grupo: string;
    turno: string;
    dudas: number;
    noEntendio: number;
    parcial: number;
    entendio: number;
    offline: number;
    online: number;
  }>(
    `SELECT
      s.nombre as materia,
      ta.semestre as semestre,
      ta.grupo as grupo,
      ta.turno as turno,
      COUNT(DISTINCT q.id) as dudas,
      SUM(CASE WHEN f.estado_comprension = 'no_entendio' THEN 1 ELSE 0 END) as noEntendio,
      SUM(CASE WHEN f.estado_comprension = 'parcial' THEN 1 ELSE 0 END) as parcial,
      SUM(CASE WHEN f.estado_comprension = 'entendio' THEN 1 ELSE 0 END) as entendio,
      SUM(CASE WHEN qs.tipo_respuesta = 'offline' THEN 1 ELSE 0 END) as offline,
      SUM(CASE WHEN qs.tipo_respuesta = 'online' THEN 1 ELSE 0 END) as online
     FROM teacher_assignments ta
      JOIN subjects s ON s.id = ta.subject_id
      LEFT JOIN question_subjects qsub ON qsub.subject_id = s.id
      LEFT JOIN questions q ON q.id = qsub.question_id
      LEFT JOIN question_students qs ON qs.question_id = q.id
      LEFT JOIN students st ON st.id = qs.student_id
      LEFT JOIN feedback f ON f.question_id = q.id AND f.student_id = qs.student_id
      WHERE ta.teacher_id = ? AND ta.id = ?
        AND (st.id IS NULL OR (st.semestre = ta.semestre AND st.grupo = ta.grupo AND st.turno = ta.turno))`,
    [teacherId, assignmentId]
  );

  const students = await getAll<{
    studentId: string;
    nombre: string;
    grupo: string;
    ultimoEstado: string;
    totalDudas: number;
  }>(
    `SELECT
      st.id as studentId,
      st.nombre,
      st.grupo,
      CASE
        WHEN MAX(CASE WHEN f.estado_comprension = 'no_entendio' THEN 3 WHEN f.estado_comprension = 'parcial' THEN 2 WHEN f.estado_comprension = 'entendio' THEN 1 ELSE 0 END) = 3 THEN 'no_entendio'
        WHEN MAX(CASE WHEN f.estado_comprension = 'no_entendio' THEN 3 WHEN f.estado_comprension = 'parcial' THEN 2 WHEN f.estado_comprension = 'entendio' THEN 1 ELSE 0 END) = 2 THEN 'parcial'
        ELSE 'entendio'
      END as ultimoEstado,
      COUNT(DISTINCT q.id) as totalDudas
     FROM teacher_assignments ta
     JOIN subjects s ON s.id = ta.subject_id
     JOIN question_subjects qsub ON qsub.subject_id = s.id
     JOIN questions q ON q.id = qsub.question_id
      JOIN question_students qs ON qs.question_id = q.id
      JOIN students st ON st.id = qs.student_id AND st.semestre = ta.semestre AND st.grupo = ta.grupo AND st.turno = ta.turno
      LEFT JOIN feedback f ON f.question_id = q.id AND f.student_id = st.id
     WHERE ta.teacher_id = ? AND ta.id = ?
     GROUP BY st.id, st.nombre, st.grupo
     ORDER BY CASE ultimoEstado WHEN 'no_entendio' THEN 0 WHEN 'parcial' THEN 1 ELSE 2 END, totalDudas DESC, st.nombre
     LIMIT 20`,
    [teacherId, assignmentId]
  );

  const topics = await getAll<{
    topicId: string;
    topicNombre: string;
    totalDudas: number;
  }>(
    `SELECT
      t.id as topicId,
      t.nombre as topicNombre,
      COUNT(DISTINCT q.id) as totalDudas
     FROM teacher_assignments ta
      JOIN question_subjects qsub ON qsub.subject_id = ta.subject_id
      JOIN questions q ON q.id = qsub.question_id
      JOIN question_students qs ON qs.question_id = q.id
      JOIN students st ON st.id = qs.student_id AND st.semestre = ta.semestre AND st.grupo = ta.grupo AND st.turno = ta.turno
      JOIN question_topics qt ON qt.question_id = q.id
      JOIN topics t ON t.id = qt.topic_id
      WHERE ta.teacher_id = ? AND ta.id = ?
      GROUP BY t.id, t.nombre
      ORDER BY totalDudas DESC, t.nombre
      LIMIT 8`,
    [teacherId, assignmentId]
  );

  return {
    summary: {
      materia: summary?.materia ?? 'Materia',
      semestre: summary?.semestre ?? 0,
      grupo: summary?.grupo ?? '-',
      turno: summary?.turno ?? '-',
      dudas: summary?.dudas ?? 0,
      noEntendio: summary?.noEntendio ?? 0,
      parcial: summary?.parcial ?? 0,
      entendio: summary?.entendio ?? 0,
      offline: summary?.offline ?? 0,
      online: summary?.online ?? 0,
    },
    students,
    topics,
  };
}

export async function getTeacherAssignmentsForView(teacherId: string) {
  return getAll<{
    id: string;
    materia: string;
    semestre: number;
    grupo: string;
    turno: string;
  }>(
    `SELECT ta.id, s.nombre as materia, ta.semestre, ta.grupo, ta.turno
     FROM teacher_assignments ta
     JOIN subjects s ON s.id = ta.subject_id
     WHERE ta.teacher_id = ?
     ORDER BY ta.semestre, ta.grupo`,
    [teacherId]
  );
}
