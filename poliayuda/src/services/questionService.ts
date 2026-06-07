import type { SQLiteDatabase } from 'expo-sqlite';
import { getAll, getOne, withTransaction } from '@/src/database/db';
import { Question } from '@/src/data/models';
import { askOnlineAi } from '@/src/services/aiService';
import { getIsOnline } from '@/src/services/network';
import { getTopicById } from '@/src/services/topicService';

const now = () => new Date().toISOString();
const nextId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function enqueueSync(
  db: SQLiteDatabase,
  args: { tabla: string; registroId: string; operacion: 'insert' | 'update' | 'delete'; datos: Record<string, unknown> }
) {
  await db.runAsync(
    'INSERT INTO sync_queue (id, tabla, registro_id, operacion, datos, intentos, created_at, proximo_intento) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [nextId(), args.tabla, args.registroId, args.operacion, JSON.stringify(args.datos), 0, now(), now()]
  );
}

function buildLocalAnswer(topic: {
  contenido_local: string;
  ejemplo_local: string;
  errores_comunes: string;
  guia_emergencia: string;
}) {
  return [
    `Idea clave:\n${topic.contenido_local}`,
    `Ejemplo:\n${topic.ejemplo_local}`,
    `Error común:\n${topic.errores_comunes}`,
    `Guía rápida:\n${topic.guia_emergencia}`,
  ].join('\n\n');
}

async function getLocalSeedAnswer(topicId: string) {
  const row = await getOne<{ respuesta_local: string }>(
    `SELECT q.respuesta_local
     FROM question_topics qt
     JOIN questions q ON q.id = qt.question_id
     WHERE qt.topic_id = ?
     ORDER BY q.created_at DESC
     LIMIT 1`,
    [topicId]
  );
  return row?.respuesta_local ?? null;
}

export async function createQuestionWithRelations(args: {
  pregunta: string;
  student_id: string;
  subject_id: string;
  topic_id: string;
}) {
  const topic = await getTopicById(args.topic_id);
  if (!topic) throw new Error('Topic no encontrado');

  const isOnline = await getIsOnline();
  const questionId = nextId();
  const seededAnswer = await getLocalSeedAnswer(args.topic_id);
  const respuesta_local = seededAnswer ?? buildLocalAnswer(topic);
  const onlineAnswer = isOnline
    ? await askOnlineAi({
        pregunta: args.pregunta,
        tema: topic.nombre,
        context: {
          localQuestionId: questionId,
          studentId: args.student_id,
          subjectId: args.subject_id,
          topicId: args.topic_id,
        },
      })
    : null;
  const tipoRespuesta = onlineAnswer ? 'online' : 'offline';
  const status = onlineAnswer ? 'respondida_ia' : 'local';
  const respuesta_ia = onlineAnswer?.respuesta_ia ?? respuesta_local;

  await withTransaction(async (db) => {
    const questionStudentLocalId = nextId();
    const questionSubjectLocalId = nextId();
    const questionTopicLocalId = nextId();

    await db.runAsync(
      'INSERT INTO questions (id, pregunta, respuesta_local, respuesta_ia, created_at, synced_at, answer_count) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [questionId, args.pregunta, respuesta_local, respuesta_ia, now(), onlineAnswer ? now() : null, onlineAnswer ? 1 : 0]
    );
    await db.runAsync(
      'INSERT INTO question_students (id, question_id, student_id, status, tipo_respuesta) VALUES (?, ?, ?, ?, ?)',
      [questionStudentLocalId, questionId, args.student_id, status, tipoRespuesta]
    );
    await db.runAsync('INSERT INTO question_subjects (id, question_id, subject_id) VALUES (?, ?, ?)', [
      questionSubjectLocalId,
      questionId,
      args.subject_id,
    ]);
    await db.runAsync('INSERT INTO question_topics (id, question_id, topic_id) VALUES (?, ?, ?)', [
      questionTopicLocalId,
      questionId,
      args.topic_id,
    ]);

    await enqueueSync(db, {
      tabla: 'questions',
      registroId: questionId,
      operacion: 'insert',
      datos: {
        pregunta: args.pregunta,
        respuesta_local,
      },
    });
    await enqueueSync(db, {
      tabla: 'question_students',
      registroId: questionStudentLocalId,
      operacion: 'insert',
      datos: {
        question_id: questionId,
        student_id: args.student_id,
        status,
        tipo_respuesta: tipoRespuesta,
      },
    });
    await enqueueSync(db, {
      tabla: 'question_subjects',
      registroId: questionSubjectLocalId,
      operacion: 'insert',
      datos: {
        question_id: questionId,
        subject_id: args.subject_id,
      },
    });
    await enqueueSync(db, {
      tabla: 'question_topics',
      registroId: questionTopicLocalId,
      operacion: 'insert',
      datos: {
        question_id: questionId,
        topic_id: args.topic_id,
      },
    });

    if (onlineAnswer) {
      const answerId = nextId();
      await db.runAsync(
        'INSERT INTO question_answers (id, question_id, respuesta, fuente, modelo, latencia_ms, created_at, synced_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [answerId, questionId, onlineAnswer.respuesta_ia, onlineAnswer.fuente ?? 'online', null, null, now(), now()]
      );

      const queueId = nextId();
      const remoteQuestionId =
        onlineAnswer.remote_question_id != null ? String(onlineAnswer.remote_question_id) : null;
      await db.runAsync(
        'INSERT INTO sync_queue (id, tabla, registro_id, operacion, datos, intentos, created_at, proximo_intento) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          queueId,
          'question_answers',
          answerId,
          'insert',
          JSON.stringify({
              question_id: questionId,
              respuesta: onlineAnswer.respuesta_ia,
              fuente: onlineAnswer.fuente ?? 'online',
              modelo: null,
              latencia_ms: null,
              remote_question_id: remoteQuestionId,
              remote_answer_id: onlineAnswer.remote_answer_id != null ? String(onlineAnswer.remote_answer_id) : null,
            }),
          0,
          now(),
          now(),
        ]
      );
    }
  });

  return { questionId, mode: tipoRespuesta as 'offline' | 'online' };
}

export async function getQuestionById(id: string) {
  return getOne<Question>('SELECT * FROM questions WHERE id = ?', [id]);
}

export async function getRenderedAnswer(questionId: string) {
  const row = await getOne<{ tipo_respuesta: 'offline' | 'online'; respuesta_local: string; respuesta_ia: string }>(
    `SELECT qs.tipo_respuesta, q.respuesta_local, q.respuesta_ia
     FROM question_students qs
     JOIN questions q ON q.id = qs.question_id
     WHERE qs.question_id = ?
     LIMIT 1`,
    [questionId]
  );
  if (!row) return null;
  return {
    mode: row.tipo_respuesta,
    text: row.tipo_respuesta === 'online' ? row.respuesta_ia : row.respuesta_local,
  };
}

export async function getStudentHistory(studentId: string) {
  return getAll<{
    question_id: string;
    pregunta: string;
    created_at: string;
    subject_nombre: string;
    topic_nombre: string;
    tipo_respuesta: string;
    status: string;
    estado_comprension: string | null;
    comentario: string | null;
  }>(
    `SELECT
      q.id as question_id,
      q.pregunta,
      q.created_at,
      s.nombre as subject_nombre,
      t.nombre as topic_nombre,
      qs.tipo_respuesta,
      qs.status,
      f.estado_comprension,
      f.comentario
     FROM question_students qs
     JOIN questions q ON q.id = qs.question_id
     JOIN question_subjects qsu ON qsu.question_id = q.id
     JOIN subjects s ON s.id = qsu.subject_id
     JOIN question_topics qt ON qt.question_id = q.id
     JOIN topics t ON t.id = qt.topic_id
     LEFT JOIN feedback f ON f.question_id = q.id AND f.student_id = qs.student_id
     WHERE qs.student_id = ?
     ORDER BY q.created_at DESC`,
    [studentId]
  );
}
