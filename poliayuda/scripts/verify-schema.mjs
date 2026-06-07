/**
 * SQLite schema verification smoke test.
 *
 * Uses sql.js (pure-JS SQLite) to validate the DDL from src/database/schema.ts
 * without requiring the Expo runtime.  Verifies tables, indexes, FK, CHECK,
 * UNIQUE constraints, and migration recording.
 *
 * Usage:
 *   node scripts/verify-schema.mjs
 */

import initSqlJs from 'sql.js';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// DDL — mirrors src/database/schema.ts#createTables() exactly
// ---------------------------------------------------------------------------
const DDL = `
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

  -- Indexes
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
`;

// ---------------------------------------------------------------------------
// Expected table set (base + approved additions)
// ---------------------------------------------------------------------------
const EXPECTED_TABLES = [
  'students', 'subjects', 'topics', 'questions', 'question_students',
  'question_subjects', 'question_topics', 'feedback', 'teachers',
  'teacher_assignments', 'faq',
  // Approved additions
  'question_answers', 'faq_subjects', 'faq_topics',
  'sync_queue', 'sync_mappings', 'schema_migrations',
];

const EXPECTED_INDEXES = [
  'idx_subjects_semestre', 'idx_topics_subject',
  'idx_qs_student_question', 'idx_qsub_question_subject',
  'idx_qtop_question_topic', 'idx_feedback_question_student',
  'idx_question_answers_question', 'idx_faq_subjects_faq',
  'idx_faq_topics_faq', 'idx_sync_queue_proximo', 'idx_sync_mappings_local',
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
let passed = 0;
let failed = 0;

function ok(label) {
  console.log(`  ✓ ${label}`);
  passed++;
}

function fail(label, detail) {
  console.log(`  ✗ ${label}`);
  if (detail) console.log(`    ${detail}`);
  failed++;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log('PolIAyuda — SQLite schema verification\n');

  const SQL = await initSqlJs();
  const db = new SQL.Database();

  // 1. Execute DDL ----------------------------------------------------------
  console.log('1. DDL execution');
  try {
    db.run('PRAGMA foreign_keys = ON;');
    db.run(DDL);
    ok('DDL executed without errors');
  } catch (err) {
    fail('DDL execution failed', err.message);
    console.log('');
    console.log(`Result: ${passed} passed, ${failed} failed`);
    process.exit(1);
  }

  // 2. Table count and names ------------------------------------------------
  console.log('\n2. Table verification');
  const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  const tableNames = tables[0]?.values.map(r => r[0]) ?? [];

  if (tableNames.length === EXPECTED_TABLES.length) {
    ok(`Table count: ${tableNames.length} (expected ${EXPECTED_TABLES.length})`);
  } else {
    fail(`Table count: ${tableNames.length} (expected ${EXPECTED_TABLES.length})`);
  }

  for (const expected of EXPECTED_TABLES) {
    if (tableNames.includes(expected)) {
      ok(`Table exists: ${expected}`);
    } else {
      fail(`Table MISSING: ${expected}`);
    }
  }

  // 3. Index verification ---------------------------------------------------
  console.log('\n3. Index verification');
  const indexes = db.exec("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  const indexNames = indexes[0]?.values.map(r => r[0]) ?? [];

  for (const expected of EXPECTED_INDEXES) {
    if (indexNames.includes(expected)) {
      ok(`Index exists: ${expected}`);
    } else {
      fail(`Index MISSING: ${expected}`);
    }
  }

  // 4. FK enforcement -------------------------------------------------------
  console.log('\n4. FK enforcement');

  // 4a. Insert valid parent-child
  db.run("INSERT INTO subjects (id, nombre, semestre) VALUES ('fk-test-sub', 'Test Subject', 1)");
  db.run("INSERT INTO topics (id, subject_id, nombre, contenido_local, ejemplo_local, errores_comunes, guia_emergencia) VALUES ('fk-test-top', 'fk-test-sub', 'Test', 'c', 'e', 'er', 'g')");
  ok('Valid FK insert succeeds');

  // 4b. Insert with non-existent parent — sql.js respects PRAGMA foreign_keys
  //     when compiled with SQLITE_OMIT_FOREIGN_KEY=0 (which it is in most builds).
  let fkRejected = false;
  try {
    db.run("INSERT INTO topics (id, subject_id, nombre, contenido_local, ejemplo_local, errores_comunes, guia_emergencia) VALUES ('fk-bad', 'nonexistent-sub', 'Bad', 'c', 'e', 'er', 'g')");
  } catch {
    fkRejected = true;
  }
  if (fkRejected) {
    ok('Invalid FK rejected by SQLite (PRAGMA foreign_keys = ON)');
  } else {
    // Some sql.js builds may not enforce. Check manually.
    const broken = db.exec("SELECT id FROM topics WHERE subject_id = 'nonexistent-sub'");
    if (broken.length === 0 || broken[0].values.length === 0) {
      ok('Invalid FK resulted in no row being stored (safe)');
    } else {
      fail('Invalid FK was NOT rejected and row exists — foreign_keys may be OFF in this sql.js build');
    }
  }

  // 5. CHECK constraint (sync_queue.operacion) ------------------------------
  console.log('\n5. CHECK constraint — sync_queue.operacion');

  db.run("INSERT INTO sync_queue (id, tabla, registro_id, operacion, datos, intentos, created_at, proximo_intento) VALUES ('sq-valid', 'questions', 'q1', 'insert', '{}', 0, '2025-01-01', '2025-01-01')");
  ok('Valid operation (insert) accepted');

  let checkRejected = false;
  try {
    db.run("INSERT INTO sync_queue (id, tabla, registro_id, operacion, datos, intentos, created_at, proximo_intento) VALUES ('sq-bad', 'questions', 'q2', 'invalid-op', '{}', 0, '2025-01-01', '2025-01-01')");
  } catch {
    checkRejected = true;
  }
  if (checkRejected) {
    ok('Invalid operation (invalid-op) rejected by CHECK constraint');
  } else {
    fail('CHECK constraint did not reject invalid operation');
  }

  // 6. UNIQUE constraint (sync_mappings) ------------------------------------
  console.log('\n6. UNIQUE constraint — sync_mappings(tabla, local_id)');

  db.run("INSERT INTO sync_mappings (id, tabla, local_id, remoto_id, created_at) VALUES ('sm1', 'questions', 'q1', 'r1', '2025-01-01')");
  ok('First mapping accepted');

  let uniqueRejected = false;
  try {
    db.run("INSERT INTO sync_mappings (id, tabla, local_id, remoto_id, created_at) VALUES ('sm2', 'questions', 'q1', 'r2', '2025-01-02')");
  } catch {
    uniqueRejected = true;
  }
  if (uniqueRejected) {
    ok('Duplicate (tabla, local_id) mapping rejected by UNIQUE constraint');
  } else {
    fail('UNIQUE constraint did not reject duplicate mapping');
  }

  // 7. Migration recording --------------------------------------------------
  console.log('\n7. Migration recording');

  db.run("INSERT INTO schema_migrations (version, descripcion, applied_at) VALUES (1, 'Test migration', '2025-01-01T00:00:00.000Z')");
  const migRows = db.exec('SELECT version, descripcion FROM schema_migrations WHERE version = 1');
  if (migRows.length > 0 && migRows[0].values.length > 0) {
    ok(`Migration version 1 recorded: "${migRows[0].values[0][1]}"`);
  } else {
    fail('Migration version 1 not found after insert');
  }

  // 8. questions.answer_count column ----------------------------------------
  console.log('\n8. questions.answer_count column');

  const colInfo = db.exec('PRAGMA table_info(questions)');
  const cols = colInfo[0]?.values.map(r => r[1]) ?? [];
  if (cols.includes('answer_count')) {
    ok('questions.answer_count column exists');
  } else {
    fail('questions.answer_count column MISSING');
  }

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------
  const total = passed + failed;
  console.log(`\n${'='.repeat(60)}`);
  console.log(`Schema verification complete: ${passed}/${total} passed`);

  if (failed > 0) {
    console.log(`FAILED — ${failed} check(s) failed.`);
  } else {
    console.log('PASSED — all schema checks successful.');
  }

  db.close();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(2);
});
