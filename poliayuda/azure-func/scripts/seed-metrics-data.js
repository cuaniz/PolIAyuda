const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const SETTINGS = path.join(__dirname, '..', 'local.settings.json');

function loadConnectionString() {
  if (process.env.AZURE_SQL_CONNECTION_STRING) return process.env.AZURE_SQL_CONNECTION_STRING;
  const cfg = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
  const cs = cfg?.Values?.AZURE_SQL_CONNECTION_STRING;
  if (!cs) throw new Error('AZURE_SQL_CONNECTION_STRING missing (env or local.settings.json)');
  return cs;
}

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function randomBetween(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomBetween(0, i);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function randomDateInLast30Days() {
  const now = new Date();
  const daysAgo = randomBetween(0, 29);
  const date = new Date(now);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(randomBetween(8, 22));
  date.setMinutes(randomBetween(0, 59));
  date.setSeconds(randomBetween(0, 59));
  date.setMilliseconds(0);
  return date;
}

function addMs(d, ms) {
  return new Date(d.getTime() + ms);
}

function chooseFuente({ online }) {
  const r = Math.random();
  if (online) {
    if (r < 0.65) return 'gemini';
    if (r < 0.90) return 'azure_function_fallback';
    return 'local';
  }
  // offline
  if (r < 0.80) return 'local';
  if (r < 0.90) return 'gemini';
  return 'azure_function_fallback';
}

function chooseLatencyMs(fuente) {
  if (fuente === 'local') return randomBetween(20, 220);
  if (fuente === 'gemini') return randomBetween(500, 2500);
  return randomBetween(800, 4000);
}

function chooseStatus({ online, hasFeedback }) {
  if (hasFeedback) return 'retroalimentada';
  if (online) return Math.random() < 0.75 ? 'respondida_ia' : 'local';
  return Math.random() < 0.85 ? 'local' : 'respondida_ia';
}

async function connectWithRetry(cs, maxAttempts = 5) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let lastErr;
  for (let a = 1; a <= maxAttempts; a += 1) {
    try {
      // mssql supports passing the full connection string directly.
      const pool = await sql.connect(cs);
      return pool;
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || err).split('\n')[0];
      console.log(`[seed-metrics-data] Intento de conexión ${a} falló: ${err.code || 'NO_CODE'} ${msg}`);
      try {
        await sql.close();
      } catch (_) {
        // ignore
      }
      await sleep(1200 * a);
    }
  }
  throw lastErr;
}

function printUsage() {
  const lines = [
    'Uso:',
    '  node scripts/seed-metrics-data.js [--count N] [--clean | --append]',
    'Comportamiento:',
    '  --append (seguro, predeterminado): NO borra datos; solo agrega nuevas filas.',
    '  --clean: borra datos transaccionales (feedback, question_*, questions) y vuelve a insertar.',
    'Ejemplos:',
    '  node scripts/seed-metrics-data.js --append',
    '  node scripts/seed-metrics-data.js --clean',
    '  node scripts/seed-metrics-data.js --clean --count 300',
  ];
  console.log(lines.join('\n'));
}

async function run() {
  const cs = loadConnectionString();

  const args = process.argv.slice(2);
  const argSet = new Set(args);

  if (argSet.has('--help') || argSet.has('-h')) {
    printUsage();
    return;
  }

  const countIdx = args.indexOf('--count');
  const countRaw = countIdx >= 0 ? args[countIdx + 1] : undefined;
  const TOTAL_QUESTIONS = countIdx >= 0 ? Number(countRaw) : 120;
  if (!Number.isInteger(TOTAL_QUESTIONS) || TOTAL_QUESTIONS <= 0) {
    throw new Error(`Valor inválido para --count. Recibido: ${countRaw}`);
  }

  const CLEAN = argSet.has('--clean');
  if (CLEAN && argSet.has('--append')) {
    throw new Error('Usa --clean o --append (no ambos).');
  }

  let pool = await connectWithRetry(cs);

  async function reconnect() {
    try {
      await pool.close();
    } catch (_) {
      // ignore
    }
    pool = await connectWithRetry(cs);
  }

  async function queryWithRetry(makeRequest, label) {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let lastErr;
    for (let a = 1; a <= 4; a += 1) {
      try {
        return await makeRequest(pool);
      } catch (err) {
        lastErr = err;
        const code = err.code || 'NO_CODE';
        const msg = String(err?.message || err).split('\n')[0];
        console.log(`[seed-metrics-data] ${label} (intento ${a}) falló: ${code} ${msg}`);
        if (['ESOCKET', 'ETIMEOUT', 'ECONNRESET'].includes(code) || msg.includes('ECONNRESET')) {
          await reconnect();
          await sleep(800 * a);
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  }

  console.log('[seed-metrics-data] Leyendo catálogos existentes...');

  const students = (
    await queryWithRetry(
      (p) => p.request().query('SELECT id, semestre, grupo, turno FROM students ORDER BY id'),
      'leer students'
    )
  ).recordset;

  const topics = (
    await queryWithRetry(
      (p) => p.request().query('SELECT id, subject_id, nombre FROM topics ORDER BY id'),
      'leer topics'
    )
  ).recordset;

  const assignments = (
    await queryWithRetry(
      (p) =>
        p
          .request()
          .query(
            `SELECT ta.id as assignment_id, ta.subject_id, ta.semestre, ta.grupo, ta.turno, s.nombre as subject_nombre
             FROM teacher_assignments ta
             JOIN subjects s ON s.id = ta.subject_id
             ORDER BY ta.id`
          ),
      'leer teacher_assignments'
    )
  ).recordset;

  if (!students.length || !topics.length || !assignments.length) {
    throw new Error('Faltan catálogos. Asegúrate de que existan students/subjects/topics/teacher_assignments (ejecuta seed-azure.js).');
  }

  const studentsByKey = new Map();
  for (const st of students) {
    const key = `${st.semestre}|${st.grupo}|${st.turno}`;
    if (!studentsByKey.has(key)) studentsByKey.set(key, []);
    studentsByKey.get(key).push(st);
  }

  const studentsBySemester = new Map();
  for (const st of students) {
    if (!studentsBySemester.has(st.semestre)) studentsBySemester.set(st.semestre, []);
    studentsBySemester.get(st.semestre).push(st);
  }

  const topicsBySubject = new Map();
  for (const t of topics) {
    if (!topicsBySubject.has(t.subject_id)) topicsBySubject.set(t.subject_id, []);
    topicsBySubject.get(t.subject_id).push(t);
  }

  const highNeedNeedles = [
    'algebra',
    'computacion basica i',
    'geometria y trigonometria',
    'ingles i',
    'ingles ii',
  ];

  const highNeedAssignments = assignments.filter((a) => {
    const n = normalize(a.subject_nombre);
    return highNeedNeedles.some((needle) => n.includes(needle));
  });

  console.log(
    `[seed-metrics-data] Found: ${students.length} students, ${assignments.length} teacher_assignments, ${topics.length} topics. High-need assignments: ${highNeedAssignments.length}`
  );

  if (CLEAN) {
    console.log('[seed-metrics-data] Limpiando tablas transaccionales (--clean)...');
    await queryWithRetry(
      (p) =>
        p.request().batch(`
          DELETE FROM feedback;
          DELETE FROM question_topics;
          DELETE FROM question_subjects;
          DELETE FROM question_students;
          DELETE FROM question_answers;
          DELETE FROM questions;
        `),
      'clean transactional'
    );
  } else {
    console.log('[seed-metrics-data] Modo append (predeterminado). Usa --clean si quieres borrar datos transaccionales existentes.');
  }

  console.log(`[seed-metrics-data] Insertando ${TOTAL_QUESTIONS} preguntas...`);

  // Make distributions exact for Power BI (not just approximate)
  const onlineTarget = Math.round(TOTAL_QUESTIONS * 0.6);
  const onlineFlags = shuffle([
    ...Array(onlineTarget).fill(true),
    ...Array(TOTAL_QUESTIONS - onlineTarget).fill(false),
  ]);

  const feedbackTarget = Math.round(TOTAL_QUESTIONS * 0.7);
  const feedbackFlags = shuffle([
    ...Array(feedbackTarget).fill(true),
    ...Array(TOTAL_QUESTIONS - feedbackTarget).fill(false),
  ]);

  const entendioTarget = Math.round(feedbackTarget * 0.45);
  const parcialTarget = Math.round(feedbackTarget * 0.35);
  const noEntendioTarget = feedbackTarget - entendioTarget - parcialTarget;
  const feedbackEstados = shuffle([
    ...Array(entendioTarget).fill('entendio'),
    ...Array(parcialTarget).fill('parcial'),
    ...Array(noEntendioTarget).fill('no_entendio'),
  ]);
  let feedbackEstadoIdx = 0;

  let inserted = 0;
  let feedbackInserted = 0;
  let onlineCount = 0;
  let offlineCount = 0;
  const feedbackDist = { entendio: 0, parcial: 0, no_entendio: 0 };

  for (let i = 1; i <= TOTAL_QUESTIONS; i += 1) {
    // Choose subject via teacher assignment, biased: 60% high-need when available
    const useHighNeed = highNeedAssignments.length > 0 && Math.random() < 0.6;
    const assignment = useHighNeed ? randomChoice(highNeedAssignments) : randomChoice(assignments);

    const key = `${assignment.semestre}|${assignment.grupo}|${assignment.turno}`;
    let studentPool = studentsByKey.get(key);
    if (!studentPool || studentPool.length === 0) studentPool = studentsBySemester.get(assignment.semestre);
    if (!studentPool || studentPool.length === 0) studentPool = students;
    const student = randomChoice(studentPool);

    const subjectTopics = topicsBySubject.get(assignment.subject_id) || [];
    if (subjectTopics.length === 0) {
      // Shouldn't happen with seeded catalog, but skip safely
      i -= 1;
      continue;
    }
    const topic = randomChoice(subjectTopics);

    const online = onlineFlags[i - 1];
    const tipoRespuesta = online ? 'online' : 'offline';
    if (online) onlineCount += 1;
    else offlineCount += 1;

    const hasFeedback = feedbackFlags[i - 1];
    const status = chooseStatus({ online, hasFeedback });

    const questionCreatedAt = randomDateInLast30Days();
    const fuente = chooseFuente({ online });
    const modelo = fuente === 'gemini' ? 'gemini-pro' : null;
    const latenciaMs = chooseLatencyMs(fuente);

    const answerCreatedAt = addMs(questionCreatedAt, online ? randomBetween(5_000, 240_000) : randomBetween(1_000, 30_000));
    const feedbackCreatedAt = addMs(questionCreatedAt, randomBetween(60_000, 48 * 60 * 60 * 1000));

    const localPrefix = `seed_metrics_${Date.now()}_${i}`;
    const pregunta = `(${assignment.subject_nombre}) ${topic.nombre}: ¿Me puedes explicar este tema con un ejemplo?`;
    const respuestaLocal = `Explicación local (placeholder) para: ${topic.nombre}`;
    const respuestaAI = `Respuesta (${fuente}) sobre ${topic.nombre}.`;

    const estadoComprension = hasFeedback ? feedbackEstados[feedbackEstadoIdx++] : null;
    const comentario =
      !hasFeedback
        ? null
        : estadoComprension === 'entendio'
          ? 'Entendí perfectamente este concepto.'
          : estadoComprension === 'parcial'
            ? 'Entendí parcialmente, necesito más práctica.'
            : 'No entendí, necesito ayuda adicional.';

    if (hasFeedback) {
      feedbackDist[estadoComprension] += 1;
    }

    const insertOnce = async () => {
      const req = pool.request();
      req.input('q_local_id', sql.NVarChar(255), `${localPrefix}_q`);
      req.input('pregunta', sql.NVarChar(sql.MAX), pregunta);
      req.input('respuesta_local', sql.NVarChar(sql.MAX), respuestaLocal);
      req.input('q_created_at', sql.DateTime2, questionCreatedAt);

      req.input('qs_local_id', sql.NVarChar(255), `${localPrefix}_qs`);
      req.input('student_id', sql.Int, student.id);
      req.input('status', sql.NVarChar(50), status);
      req.input('tipo_respuesta', sql.NVarChar(20), tipoRespuesta);

      req.input('qsub_local_id', sql.NVarChar(255), `${localPrefix}_qsub`);
      req.input('subject_id', sql.Int, assignment.subject_id);

      req.input('qt_local_id', sql.NVarChar(255), `${localPrefix}_qt`);
      req.input('topic_id', sql.Int, topic.id);

      req.input('qa_local_id', sql.NVarChar(255), `${localPrefix}_qa`);
      req.input('respuesta', sql.NVarChar(sql.MAX), respuestaAI);
      req.input('fuente', sql.NVarChar(100), fuente);
      req.input('modelo', sql.NVarChar(100), modelo);
      req.input('latencia_ms', sql.Int, latenciaMs);
      req.input('a_created_at', sql.DateTime2, answerCreatedAt);

      req.input('has_feedback', sql.Bit, hasFeedback ? 1 : 0);
      req.input('fb_local_id', sql.NVarChar(255), `${localPrefix}_fb`);
      req.input('estado_comprension', sql.NVarChar(50), estadoComprension);
      req.input('comentario', sql.NVarChar(sql.MAX), comentario);
      req.input('fb_created_at', sql.DateTime2, feedbackCreatedAt);

      // One round-trip per question; all-or-nothing per question.
      return await req.query(`
        BEGIN TRY
          BEGIN TRAN;

          DECLARE @question_id INT;

          INSERT INTO questions (local_id, pregunta, respuesta_local, created_at)
          VALUES (@q_local_id, @pregunta, @respuesta_local, @q_created_at);

          SET @question_id = SCOPE_IDENTITY();

          INSERT INTO question_students (local_id, question_id, student_id, status, tipo_respuesta)
          VALUES (@qs_local_id, @question_id, @student_id, @status, @tipo_respuesta);

          INSERT INTO question_subjects (local_id, question_id, subject_id)
          VALUES (@qsub_local_id, @question_id, @subject_id);

          INSERT INTO question_topics (local_id, question_id, topic_id)
          VALUES (@qt_local_id, @question_id, @topic_id);

          INSERT INTO question_answers (local_id, question_id, respuesta, fuente, modelo, latencia_ms, created_at)
          VALUES (@qa_local_id, @question_id, @respuesta, @fuente, @modelo, @latencia_ms, @a_created_at);

          IF (@has_feedback = 1)
          BEGIN
            INSERT INTO feedback (local_id, question_id, student_id, estado_comprension, comentario, created_at)
            VALUES (@fb_local_id, @question_id, @student_id, @estado_comprension, @comentario, @fb_created_at);
          END

          COMMIT;
        END TRY
        BEGIN CATCH
          IF @@TRANCOUNT > 0 ROLLBACK;
          THROW;
        END CATCH
      `);
    };

    await queryWithRetry(() => insertOnce(), `insert q#${i}`);

    inserted += 1;
    if (hasFeedback) feedbackInserted += 1;

    if (i % 20 === 0) {
      console.log(`  progreso: ${i}/${TOTAL_QUESTIONS}`);
    }
  }

  console.log('[seed-metrics-data] Validando invariantes...');

  const validation = (
    await queryWithRetry(
      (p) =>
        p.request().query(`
          SELECT
            (SELECT COUNT(*) FROM questions) as questions,
            (SELECT COUNT(*) FROM question_students) as question_students,
            (SELECT COUNT(*) FROM question_subjects) as question_subjects,
            (SELECT COUNT(*) FROM question_topics) as question_topics,
            (SELECT COUNT(*) FROM question_answers) as question_answers,
            (SELECT COUNT(*) FROM feedback) as feedback,
            (SELECT COUNT(*)
              FROM questions q
              LEFT JOIN question_students qs ON qs.question_id = q.id
              LEFT JOIN question_subjects qsub ON qsub.question_id = q.id
              LEFT JOIN question_topics qt ON qt.question_id = q.id
              LEFT JOIN question_answers qa ON qa.question_id = q.id
              WHERE qs.id IS NULL OR qsub.id IS NULL OR qt.id IS NULL OR qa.id IS NULL
            ) as questions_missing_required,
            (SELECT COUNT(*)
              FROM feedback f
              LEFT JOIN question_students qs ON qs.question_id = f.question_id AND qs.student_id = f.student_id
              WHERE qs.id IS NULL
            ) as feedback_not_matching_question_student
        `),
      'validation queries'
    )
  ).recordset[0];

  console.log('--- Resumen del seed ---');
  console.log(`Inserted questions: ${inserted}`);
  console.log(`Online/offline (by question): ${onlineCount}/${offlineCount}`);
  console.log(`Feedback questions (target ~70%): ${feedbackInserted}`);
  console.log(`Feedback dist: entendio=${feedbackDist.entendio}, parcial=${feedbackDist.parcial}, no_entendio=${feedbackDist.no_entendio}`);

  console.log('--- Totales en BD ---');
  Object.entries(validation).forEach(([k, v]) => console.log(`${k}: ${v}`));

  if (validation.questions_missing_required !== 0 || validation.feedback_not_matching_question_student !== 0) {
    throw new Error('Falló la validación: se rompió alguna invariante. Revisa los conteos de arriba.');
  }

  await pool.close();
  console.log('Seed completado.');
}

run().catch((err) => {
  const msg = String(err?.message || err).split('\n')[0];
  console.error('[seed-metrics-data] ERROR:', err.code || '', msg);
  process.exit(1);
});
