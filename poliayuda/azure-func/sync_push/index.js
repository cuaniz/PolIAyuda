const { getPool } = require('../db/connection');

function nowIso() {
  return new Date().toISOString();
}

async function findIdByLocalId(pool, table, localId) {
  const result = await pool
    .request()
    .input('local_id', localId)
    .query(`SELECT TOP 1 id FROM ${table} WHERE local_id = @local_id`);
  return result.recordset[0]?.id ?? null;
}

async function upsertQuestion(pool, operation) {
  const localId = operation.registro_id;
  const payload = operation.datos;

  const existingId = await findIdByLocalId(pool, 'questions', localId);
  if (existingId) {
    await pool
      .request()
      .input('id', existingId)
      .input('pregunta', payload.pregunta)
      .input('respuesta_local', payload.respuesta_local)
      .query('UPDATE questions SET pregunta = @pregunta, respuesta_local = @respuesta_local, updated_at = GETUTCDATE() WHERE id = @id');
    return { remote_id: existingId, status: 'updated' };
  }

  const inserted = await pool
    .request()
    .input('local_id', localId)
    .input('pregunta', payload.pregunta)
    .input('respuesta_local', payload.respuesta_local)
    .query('INSERT INTO questions (local_id, pregunta, respuesta_local) OUTPUT INSERTED.id VALUES (@local_id, @pregunta, @respuesta_local)');
  return { remote_id: inserted.recordset[0].id, status: 'inserted' };
}

async function upsertQuestionStudent(pool, operation) {
  const localId = operation.registro_id;
  const payload = operation.datos;
  const questionId = await findIdByLocalId(pool, 'questions', payload.question_id);
  const studentId = await findIdByLocalId(pool, 'students', payload.student_id);
  if (!questionId || !studentId) throw new Error('missing_remote_dependency_question_student');

  const existing = await findIdByLocalId(pool, 'question_students', localId);
  if (existing) {
    await pool
      .request()
      .input('id', existing)
      .input('status', payload.status)
      .input('tipo_respuesta', payload.tipo_respuesta ?? null)
      .query('UPDATE question_students SET status = @status, tipo_respuesta = @tipo_respuesta WHERE id = @id');
    return { remote_id: existing, status: 'updated' };
  }

  const inserted = await pool
    .request()
    .input('local_id', localId)
    .input('question_id', questionId)
    .input('student_id', studentId)
    .input('status', payload.status)
    .input('tipo_respuesta', payload.tipo_respuesta ?? null)
    .query(
      'INSERT INTO question_students (local_id, question_id, student_id, status, tipo_respuesta) OUTPUT INSERTED.id VALUES (@local_id, @question_id, @student_id, @status, @tipo_respuesta)'
    );
  return { remote_id: inserted.recordset[0].id, status: 'inserted' };
}

async function upsertQuestionSubject(pool, operation) {
  const localId = operation.registro_id;
  const payload = operation.datos;
  const questionId = await findIdByLocalId(pool, 'questions', payload.question_id);
  const subjectId = await findIdByLocalId(pool, 'subjects', payload.subject_id);
  if (!questionId || !subjectId) throw new Error('missing_remote_dependency_question_subject');

  const existing = await findIdByLocalId(pool, 'question_subjects', localId);
  if (existing) return { remote_id: existing, status: 'kept' };

  const inserted = await pool
    .request()
    .input('local_id', localId)
    .input('question_id', questionId)
    .input('subject_id', subjectId)
    .query('INSERT INTO question_subjects (local_id, question_id, subject_id) OUTPUT INSERTED.id VALUES (@local_id, @question_id, @subject_id)');
  return { remote_id: inserted.recordset[0].id, status: 'inserted' };
}

async function upsertQuestionTopic(pool, operation) {
  const localId = operation.registro_id;
  const payload = operation.datos;
  const questionId = await findIdByLocalId(pool, 'questions', payload.question_id);
  const topicId = await findIdByLocalId(pool, 'topics', payload.topic_id);
  if (!questionId || !topicId) throw new Error('missing_remote_dependency_question_topic');

  const existing = await findIdByLocalId(pool, 'question_topics', localId);
  if (existing) return { remote_id: existing, status: 'kept' };

  const inserted = await pool
    .request()
    .input('local_id', localId)
    .input('question_id', questionId)
    .input('topic_id', topicId)
    .query('INSERT INTO question_topics (local_id, question_id, topic_id) OUTPUT INSERTED.id VALUES (@local_id, @question_id, @topic_id)');
  return { remote_id: inserted.recordset[0].id, status: 'inserted' };
}

async function upsertFeedback(pool, operation) {
  const localId = operation.registro_id;
  const payload = operation.datos;
  const questionId = await findIdByLocalId(pool, 'questions', payload.question_id);
  const studentId = await findIdByLocalId(pool, 'students', payload.student_id);
  if (!questionId || !studentId) throw new Error('missing_remote_dependency_feedback');

  const existing = await findIdByLocalId(pool, 'feedback', localId);
  if (existing) {
    await pool
      .request()
      .input('id', existing)
      .input('estado', payload.estado_comprension)
      .input('comentario', payload.comentario ?? '')
      .query('UPDATE feedback SET estado_comprension = @estado, comentario = @comentario, updated_at = GETUTCDATE() WHERE id = @id');
    return { remote_id: existing, status: 'updated' };
  }

  const inserted = await pool
    .request()
    .input('local_id', localId)
    .input('question_id', questionId)
    .input('student_id', studentId)
    .input('estado', payload.estado_comprension)
    .input('comentario', payload.comentario ?? '')
    .query(
      'INSERT INTO feedback (local_id, question_id, student_id, estado_comprension, comentario) OUTPUT INSERTED.id VALUES (@local_id, @question_id, @student_id, @estado, @comentario)'
    );
  return { remote_id: inserted.recordset[0].id, status: 'inserted' };
}

async function upsertQuestionAnswer(pool, operation) {
  const localId = operation.registro_id;
  const payload = operation.datos;
  const questionId = await findIdByLocalId(pool, 'questions', payload.question_id);
  if (!questionId) throw new Error('missing_remote_dependency_question_answer');

  const existing = await findIdByLocalId(pool, 'question_answers', localId);
  if (existing) {
    await pool
      .request()
      .input('id', existing)
      .input('respuesta', payload.respuesta)
      .input('fuente', payload.fuente ?? 'online')
      .query('UPDATE question_answers SET respuesta = @respuesta, fuente = @fuente WHERE id = @id');
    return { remote_id: existing, status: 'updated' };
  }

  const inserted = await pool
    .request()
    .input('local_id', localId)
    .input('question_id', questionId)
    .input('respuesta', payload.respuesta)
    .input('fuente', payload.fuente ?? 'online')
    .input('modelo', payload.modelo ?? null)
    .input('latencia_ms', payload.latencia_ms ?? null)
    .query(
      'INSERT INTO question_answers (local_id, question_id, respuesta, fuente, modelo, latencia_ms) OUTPUT INSERTED.id VALUES (@local_id, @question_id, @respuesta, @fuente, @modelo, @latencia_ms)'
    );
  return { remote_id: inserted.recordset[0].id, status: 'inserted' };
}

const handlers = {
  questions: upsertQuestion,
  question_students: upsertQuestionStudent,
  question_subjects: upsertQuestionSubject,
  question_topics: upsertQuestionTopic,
  feedback: upsertFeedback,
  question_answers: upsertQuestionAnswer,
};

module.exports = async function (context, req) {
  const operations = Array.isArray(req.body?.operations) ? req.body.operations : [];
  if (operations.length === 0) {
    context.res = {
      status: 400,
      body: { error: 'operations is required' },
    };
    return;
  }

  try {
    const pool = await getPool();
    const results = [];

    for (const operation of operations) {
      const handler = handlers[operation.tabla];
      if (!handler) {
        results.push({
          queue_id: operation.queue_id,
          tabla: operation.tabla,
          success: false,
          error: 'unsupported_table',
        });
        continue;
      }

      try {
        const applied = await handler(pool, operation);
        results.push({
          queue_id: operation.queue_id,
          tabla: operation.tabla,
          success: true,
          remote_id: applied.remote_id,
          action: applied.status,
          synced_at: nowIso(),
        });
      } catch (error) {
        results.push({
          queue_id: operation.queue_id,
          tabla: operation.tabla,
          success: false,
          error: error.message || 'sync_error',
        });
      }
    }

    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: { results },
    };
  } catch (error) {
    context.res = {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
      body: { error: error.message || 'internal_error' },
    };
  }
};
