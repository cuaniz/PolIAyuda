import { getDb } from '@/src/database/db';

export async function createTables() {
  const db = await getDb();

  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      boleta TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      grupo TEXT NOT NULL,
      turno TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL,
      semestre INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL,
      nombre TEXT NOT NULL,
      contenido_local TEXT NOT NULL,
      ejemplo_local TEXT NOT NULL,
      errores_comunes TEXT NOT NULL,
      guia_emergencia TEXT NOT NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      pregunta TEXT NOT NULL,
      respuesta_local TEXT NOT NULL,
      respuesta_ia TEXT NOT NULL,
      created_at TEXT NOT NULL,
      synced_at TEXT,
      answer_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS question_students (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      status TEXT NOT NULL,
      tipo_respuesta TEXT,
      FOREIGN KEY (question_id) REFERENCES questions(id),
      FOREIGN KEY (student_id) REFERENCES students(id)
    );

    CREATE TABLE IF NOT EXISTS question_subjects (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      FOREIGN KEY (question_id) REFERENCES questions(id),
      FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );

    CREATE TABLE IF NOT EXISTS question_topics (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      FOREIGN KEY (question_id) REFERENCES questions(id),
      FOREIGN KEY (topic_id) REFERENCES topics(id)
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      student_id TEXT NOT NULL,
      estado_comprension TEXT NOT NULL,
      comentario TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (question_id) REFERENCES questions(id),
      FOREIGN KEY (student_id) REFERENCES students(id)
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id TEXT PRIMARY KEY,
      numero_empleado TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teacher_assignments (
      id TEXT PRIMARY KEY,
      teacher_id TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      semestre INTEGER NOT NULL,
      grupo TEXT NOT NULL,
      turno TEXT NOT NULL,
      FOREIGN KEY (teacher_id) REFERENCES teachers(id),
      FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );

    CREATE TABLE IF NOT EXISTS faq (
      id TEXT PRIMARY KEY,
      audiencia TEXT NOT NULL,
      categoria TEXT NOT NULL,
      pregunta TEXT NOT NULL,
      respuesta TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS question_answers (
      id TEXT PRIMARY KEY,
      question_id TEXT NOT NULL,
      respuesta TEXT NOT NULL,
      fuente TEXT NOT NULL DEFAULT 'local',
      modelo TEXT,
      latencia_ms INTEGER,
      created_at TEXT NOT NULL,
      synced_at TEXT,
      FOREIGN KEY (question_id) REFERENCES questions(id)
    );

    CREATE TABLE IF NOT EXISTS faq_subjects (
      id TEXT PRIMARY KEY,
      faq_id TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      FOREIGN KEY (faq_id) REFERENCES faq(id),
      FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );

    CREATE TABLE IF NOT EXISTS faq_topics (
      id TEXT PRIMARY KEY,
      faq_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      FOREIGN KEY (faq_id) REFERENCES faq(id),
      FOREIGN KEY (topic_id) REFERENCES topics(id)
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      tabla TEXT NOT NULL,
      registro_id TEXT NOT NULL,
      operacion TEXT NOT NULL CHECK(operacion IN ('insert','update','delete')),
      datos TEXT NOT NULL,
      intentos INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      proximo_intento TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_mappings (
      id TEXT PRIMARY KEY,
      tabla TEXT NOT NULL,
      local_id TEXT NOT NULL,
      remoto_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(tabla, local_id)
    );

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      descripcion TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_subjects_semestre ON subjects(semestre);
    CREATE INDEX IF NOT EXISTS idx_topics_subject ON topics(subject_id);
    CREATE INDEX IF NOT EXISTS idx_qs_student_question ON question_students(student_id, question_id);
    CREATE INDEX IF NOT EXISTS idx_qsub_question_subject ON question_subjects(question_id, subject_id);
    CREATE INDEX IF NOT EXISTS idx_qtop_question_topic ON question_topics(question_id, topic_id);
    CREATE INDEX IF NOT EXISTS idx_feedback_question_student ON feedback(question_id, student_id);
    CREATE INDEX IF NOT EXISTS idx_question_answers_question ON question_answers(question_id);
    CREATE INDEX IF NOT EXISTS idx_faq_subjects_faq ON faq_subjects(faq_id, subject_id);
    CREATE INDEX IF NOT EXISTS idx_faq_topics_faq ON faq_topics(faq_id, topic_id);
    CREATE INDEX IF NOT EXISTS idx_sync_queue_proximo ON sync_queue(proximo_intento);
    CREATE INDEX IF NOT EXISTS idx_sync_mappings_local ON sync_mappings(tabla, local_id);
  `);

  const questionColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(questions)');
  const hasAnswerCount = questionColumns.some((column) => column.name === 'answer_count');
  if (!hasAnswerCount) {
    await db.execAsync('ALTER TABLE questions ADD COLUMN answer_count INTEGER NOT NULL DEFAULT 0;');
  }
}
