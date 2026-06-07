import { getDb } from '@/src/database/db';

type TopicRow = {
  id: string;
  subject_id: string;
  nombre: string;
  contenido_local: string;
  ejemplo_local: string;
  errores_comunes: string;
  guia_emergencia: string;
};

function generateId() {
  return Math.random().toString(36).substring(2, 10);
}

const buildRespuestaLocal = (topic: TopicRow) =>
  [
    `Explicación: ${topic.contenido_local}`,
    `Ejemplo: ${topic.ejemplo_local}`,
    `Error común: ${topic.errores_comunes}`,
    `Guía: ${topic.guia_emergencia}`,
  ].join('\n');

const buildQuestionTemplates = (topic: TopicRow) => [
  {
    pregunta: `¿Qué es ${topic.nombre}?`,
    respuesta: buildRespuestaLocal(topic),
  },
  {
    pregunta: `Resuelve un ejemplo básico de ${topic.nombre}`,
    respuesta: buildRespuestaLocal(topic),
  },
  {
    pregunta: `¿Cuál es un error común en ${topic.nombre}?`,
    respuesta: buildRespuestaLocal(topic),
  },
];

export async function generateQuestionsFromTopics() {
  const db = await getDb();
  const topics = await db.getAllAsync<TopicRow>('SELECT * FROM topics');
  let topicsProcesados = 0;
  let preguntasGeneradas = 0;

  await db.withTransactionAsync(async () => {
    for (const topic of topics) {
      topicsProcesados += 1;
      const templates = buildQuestionTemplates(topic);

      for (const item of templates) {
        const existing = await db.getFirstAsync<{ id: string }>(
          `SELECT q.id
           FROM questions q
           JOIN question_topics qt ON qt.question_id = q.id
           WHERE qt.topic_id = ? AND q.pregunta = ?
           LIMIT 1`,
          [topic.id, item.pregunta]
        );
        if (existing?.id) continue;

        const questionId = generateId();
        const questionSubjectId = generateId();
        const questionTopicId = generateId();
        const now = new Date().toISOString();

        await db.runAsync(
          'INSERT INTO questions (id, pregunta, respuesta_local, respuesta_ia, created_at, answer_count) VALUES (?, ?, ?, ?, ?, ?)',
          [questionId, item.pregunta, item.respuesta, item.respuesta, now, 0]
        );
        await db.runAsync(
          'INSERT INTO question_subjects (id, question_id, subject_id) VALUES (?, ?, ?)',
          [questionSubjectId, questionId, topic.subject_id]
        );
        await db.runAsync(
          'INSERT INTO question_topics (id, question_id, topic_id) VALUES (?, ?, ?)',
          [questionTopicId, questionId, topic.id]
        );

        preguntasGeneradas += 1;
      }
    }
  });

  console.log({
    topicsProcesados,
    preguntasGeneradas,
  });

  return { topicsProcesados, preguntasGeneradas };
}
