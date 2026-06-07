const { getPool } = require('../db/connection');

module.exports = async function (context, req) {
  const studentLocalId = req.query?.studentId;
  const boleta = req.query?.boleta;

  if (!studentLocalId && !boleta) {
    context.res = { status: 400, body: { error: 'studentId or boleta is required' } };
    return;
  }

  try {
    const pool = await getPool();
    const studentReq = pool.request().input('student_local_id', studentLocalId || null).input('boleta', boleta || null);

    const studentResult = await studentReq.query(
      `SELECT TOP 1 id, local_id, boleta, nombre, semestre, grupo, turno, created_at
       FROM students
       WHERE (@student_local_id IS NOT NULL AND local_id = @student_local_id)
          OR (@boleta IS NOT NULL AND boleta = @boleta)`
    );

    const student = studentResult.recordset[0];
    if (!student) {
      context.res = { status: 404, body: { error: 'student_not_found' } };
      return;
    }

    const subjects = await pool
      .request()
      .input('semestre', student.semestre)
      .query('SELECT id, local_id, nombre, semestre, created_at, updated_at FROM subjects WHERE semestre = @semestre ORDER BY nombre');

    const topics = await pool
      .request()
      .input('semestre', student.semestre)
      .query(
        `SELECT t.id, t.local_id, s.local_id as subject_local_id, t.nombre, t.contenido_local, t.ejemplo_local, t.errores_comunes, t.guia_emergencia, t.created_at, t.updated_at
         FROM topics t
         JOIN subjects s ON s.id = t.subject_id
         WHERE s.semestre = @semestre
         ORDER BY s.nombre, t.nombre`
      );

    const assignments = await pool
      .request()
      .input('semestre', student.semestre)
      .input('grupo', student.grupo)
      .input('turno', student.turno)
      .query(
        `SELECT ta.id, ta.local_id, t.local_id as teacher_local_id, t.numero_empleado, t.nombre as teacher_nombre, s.local_id as subject_local_id, s.nombre as subject_nombre, ta.semestre, ta.grupo, ta.turno
         FROM teacher_assignments ta
         JOIN teachers t ON t.id = ta.teacher_id
         JOIN subjects s ON s.id = ta.subject_id
         WHERE ta.semestre = @semestre AND ta.grupo = @grupo AND ta.turno = @turno
         ORDER BY s.nombre`
      );

    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: {
        server_time: new Date().toISOString(),
        student,
        subjects: subjects.recordset,
        topics: topics.recordset,
        teacher_assignments: assignments.recordset,
      },
    };
  } catch (error) {
    context.res = { status: 500, body: { error: error.message || 'bootstrap_error' } };
  }
};
