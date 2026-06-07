const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const SETTINGS_PATH = path.join(__dirname, '..', 'local.settings.json');

const VALID_SUBJECT_LOCAL_IDS = [
  'sub_algebra',
  'sub_computacion_basica_i',
  'sub_desarrollo_habilidades_pensamiento',
  'sub_desarrollo_personal',
  'sub_expresion_oral_escrita_i',
  'sub_filosofia_i',
  'sub_historia_mexico_contemporaneo_i',
  'sub_ingles_i',
  'sub_orientacion_juvenil_profesional_i',
  'sub_biologia_basica',
  'sub_computacion_basica_ii',
  'sub_expresion_oral_escrita_ii',
  'sub_filosofia_ii',
  'sub_geometria_trigonometria',
  'sub_historia_mexico_contemporaneo_ii',
  'sub_ingles_ii',
  'sub_orientacion_juvenil_profesional_ii',
];

function getConnectionString() {
  const cfg = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
  const cs = cfg?.Values?.AZURE_SQL_CONNECTION_STRING;
  if (!cs) throw new Error('AZURE_SQL_CONNECTION_STRING not found in local.settings.json');
  return cs;
}

async function printCounts(pool, title) {
  const result = await pool.request().query(`
    SELECT 'students' AS tabla, COUNT(*) AS total FROM students
    UNION ALL SELECT 'subjects', COUNT(*) FROM subjects
    UNION ALL SELECT 'topics', COUNT(*) FROM topics
    UNION ALL SELECT 'teachers', COUNT(*) FROM teachers
    UNION ALL SELECT 'teacher_assignments', COUNT(*) FROM teacher_assignments
    UNION ALL SELECT 'questions', COUNT(*) FROM questions
    UNION ALL SELECT 'question_answers', COUNT(*) FROM question_answers
    UNION ALL SELECT 'question_students', COUNT(*) FROM question_students
    UNION ALL SELECT 'question_subjects', COUNT(*) FROM question_subjects
    UNION ALL SELECT 'question_topics', COUNT(*) FROM question_topics
    UNION ALL SELECT 'feedback', COUNT(*) FROM feedback
    UNION ALL SELECT 'sync_mappings', COUNT(*) FROM sync_mappings
    ORDER BY tabla;
  `);
  console.log(`\n${title}`);
  console.table(result.recordset);
}

async function run() {
  const pool = await sql.connect(getConnectionString());
  await printCounts(pool, 'Before cleanup');

  await pool.request().batch(`
    BEGIN TRANSACTION;

    DELETE FROM feedback;
    DELETE FROM question_topics;
    DELETE FROM question_subjects;
    DELETE FROM question_students;
    DELETE FROM question_answers;
    DELETE FROM questions;
    DELETE FROM sync_mappings;

    COMMIT TRANSACTION;
  `);

  for (const localId of VALID_SUBJECT_LOCAL_IDS) {
    await pool.request().input('local_id', localId).query(`
      IF NOT EXISTS (SELECT 1 FROM subjects WHERE local_id = @local_id)
      BEGIN
        PRINT 'Missing expected subject: ' + @local_id;
      END
    `);
  }

  await pool.request().query(`
    DELETE ta
    FROM teacher_assignments ta
    JOIN subjects s ON s.id = ta.subject_id
    WHERE s.local_id NOT IN (${VALID_SUBJECT_LOCAL_IDS.map((id) => `'${id}'`).join(',')});

    DELETE t
    FROM topics t
    JOIN subjects s ON s.id = t.subject_id
    WHERE s.local_id NOT IN (${VALID_SUBJECT_LOCAL_IDS.map((id) => `'${id}'`).join(',')});

    DELETE FROM subjects
    WHERE local_id NOT IN (${VALID_SUBJECT_LOCAL_IDS.map((id) => `'${id}'`).join(',')});
  `);

  await printCounts(pool, 'After cleanup');
  await pool.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
