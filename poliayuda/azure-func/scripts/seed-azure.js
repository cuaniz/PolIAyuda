const fs = require('fs');
const path = require('path');
const sql = require('mssql');

const ROOT = path.resolve(__dirname, '..', '..');
const SOURCES_TS = path.join(ROOT, 'src', 'data', 'pedefes', 'sources.ts');
const SETTINGS = path.join(__dirname, '..', 'local.settings.json');

function loadConnectionString() {
  const cfg = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
  const cs = cfg?.Values?.AZURE_SQL_CONNECTION_STRING;
  if (!cs) throw new Error('AZURE_SQL_CONNECTION_STRING missing in local.settings.json');
  return cs;
}

function parseSources() {
  const content = fs.readFileSync(SOURCES_TS, 'utf8');
  const importMatches = [...content.matchAll(/import\s+(\w+)\s+from\s+'(\.\/[^']+\.json)';/g)];
  const varToPath = new Map(importMatches.map((m) => [m[1], m[2]]));

  const sourceMatches = [...content.matchAll(/\{\s*id:\s*'([^']+)'[\s\S]*?nombre:\s*'([^']+)'[\s\S]*?semestre:\s*(\d+)[\s\S]*?data:\s*(\w+)\s+as\s+PedefesJson[\s\S]*?\}/g)];

  return sourceMatches.map((m) => {
    const jsonPath = varToPath.get(m[4]);
    if (!jsonPath) throw new Error(`Missing JSON import for ${m[4]}`);
    const absoluteJson = path.join(path.dirname(SOURCES_TS), jsonPath);
    const data = JSON.parse(fs.readFileSync(absoluteJson, 'utf8'));
    return {
      id: m[1],
      nombre: m[2],
      semestre: Number(m[3]),
      data,
    };
  });
}

function getAreaForSubject(subjectId) {
  if (subjectId.includes('algebra') || subjectId.includes('geometria_trigonometria')) return 'matematicas';
  if (subjectId.includes('biologia')) return 'ciencias';
  if (subjectId.includes('expresion_oral_escrita')) return 'comunicacion';
  if (subjectId.includes('computacion_basica')) return 'tecnologia';
  if (subjectId.includes('desarrollo_personal') || subjectId.includes('orientacion_juvenil_profesional')) {
    return 'desarrollo_personal';
  }
  return 'sociales_humanidades';
}

async function run() {
  const cs = loadConnectionString();
  const sources = parseSources();
  const pool = await sql.connect(cs);

  await pool.request().batch(`
    DELETE FROM faq_topics;
    DELETE FROM faq_subjects;
    DELETE FROM faq;
    DELETE FROM feedback;
    DELETE FROM question_topics;
    DELETE FROM question_subjects;
    DELETE FROM question_students;
    DELETE FROM question_answers;
    DELETE FROM questions;
    DELETE FROM teacher_assignments;
    DELETE FROM topics;
    DELETE FROM subjects;
    DELETE FROM teachers;
    DELETE FROM students;
  `);

  for (let i = 1; i <= 10; i += 1) {
    const semestre = i <= 5 ? 1 : 2;
    await pool
      .request()
      .input('local_id', `s${i}`)
      .input('boleta', `20240${1000 + i}`)
      .input('nombre', `Estudiante ${i}`)
      .input('semestre', semestre)
      .input('grupo', semestre === 1 ? '1IM1' : '2IM7')
      .input('turno', i % 2 === 0 ? 'Vespertino' : 'Matutino')
      .query('INSERT INTO students (local_id, boleta, nombre, semestre, grupo, turno) VALUES (@local_id, @boleta, @nombre, @semestre, @grupo, @turno)');
  }

  const subjectIdMap = new Map();
  for (const source of sources) {
    const subject = await pool
      .request()
      .input('local_id', source.id)
      .input('nombre', source.nombre)
      .input('semestre', source.semestre)
      .query('INSERT INTO subjects (local_id, nombre, semestre) OUTPUT INSERTED.id VALUES (@local_id, @nombre, @semestre)');
    const remoteSubjectId = subject.recordset[0].id;
    subjectIdMap.set(source.id, remoteSubjectId);

    for (const [index, topic] of source.data.topics.entries()) {
      const localTopicId = `${source.id}_top_${index + 1}`;
      await pool
        .request()
        .input('local_id', localTopicId)
        .input('subject_id', remoteSubjectId)
        .input('nombre', topic.nombre)
        .input('contenido_local', topic.contenido_local)
        .input('ejemplo_local', topic.ejemplo_local)
        .input('errores_comunes', topic.errores_comunes)
        .input('guia_emergencia', topic.guia_emergencia)
        .query('INSERT INTO topics (local_id, subject_id, nombre, contenido_local, ejemplo_local, errores_comunes, guia_emergencia) VALUES (@local_id, @subject_id, @nombre, @contenido_local, @ejemplo_local, @errores_comunes, @guia_emergencia)');
    }
  }

  const teachers = [
    { id: 't1', numero: 'IPN-7001', nombre: 'Profa. Mariana Rios' },
    { id: 't2', numero: 'IPN-7002', nombre: 'Prof. Luis Ortega' },
    { id: 't3', numero: 'IPN-7003', nombre: 'Profa. Diana Solis' },
    { id: 't4', numero: 'IPN-7004', nombre: 'Prof. Carlos Vega' },
    { id: 't5', numero: 'IPN-7005', nombre: 'Profa. Ana Mendez' },
  ];

  const teacherRemoteMap = new Map();
  for (const teacher of teachers) {
    const inserted = await pool
      .request()
      .input('local_id', teacher.id)
      .input('numero', teacher.numero)
      .input('nombre', teacher.nombre)
      .query('INSERT INTO teachers (local_id, numero_empleado, nombre) OUTPUT INSERTED.id VALUES (@local_id, @numero, @nombre)');
    teacherRemoteMap.set(teacher.id, inserted.recordset[0].id);
  }

  const teacherProfiles = [
    { id: 't1', areas: ['matematicas', 'ciencias'] },
    { id: 't2', areas: ['tecnologia', 'comunicacion'] },
    { id: 't3', areas: ['sociales_humanidades', 'comunicacion'] },
    { id: 't4', areas: ['desarrollo_personal', 'sociales_humanidades'] },
    { id: 't5', areas: ['ciencias', 'tecnologia', 'desarrollo_personal'] },
  ];

  const byTeacher = new Map();
  for (const profile of teacherProfiles) byTeacher.set(profile.id, new Set());

  for (const source of sources) {
    const area = getAreaForSubject(source.id);
    const eligible = teacherProfiles.filter((profile) => profile.areas.includes(area));
    const chosen = eligible.sort((a, b) => {
      const ca = byTeacher.get(a.id).size;
      const cb = byTeacher.get(b.id).size;
      if (ca !== cb) return ca - cb;
      return a.id.localeCompare(b.id);
    })[0];
    byTeacher.get(chosen.id).add(source.id);
  }

  for (const profile of teacherProfiles) {
    const current = byTeacher.get(profile.id);
    if (current.size >= 2) continue;
    const extra = sources.filter((s) => profile.areas.includes(getAreaForSubject(s.id)) && !current.has(s.id));
    for (const source of extra) {
      current.add(source.id);
      if (current.size >= 2) break;
    }
  }

  for (const profile of teacherProfiles) {
    const remoteTeacherId = teacherRemoteMap.get(profile.id);
    let idx = 0;
    for (const subjectLocalId of byTeacher.get(profile.id)) {
      const source = sources.find((s) => s.id === subjectLocalId);
      const remoteSubjectId = subjectIdMap.get(subjectLocalId);
      await pool
        .request()
        .input('local_id', `ta_${profile.id}_${subjectLocalId}`)
        .input('teacher_id', remoteTeacherId)
        .input('subject_id', remoteSubjectId)
        .input('semestre', source.semestre)
        .input('grupo', source.semestre === 1 ? '1IM1' : '2IM7')
        .input('turno', idx % 2 === 0 ? 'Matutino' : 'Vespertino')
        .query(
          'INSERT INTO teacher_assignments (local_id, teacher_id, subject_id, semestre, grupo, turno) VALUES (@local_id, @teacher_id, @subject_id, @semestre, @grupo, @turno)'
        );
      idx += 1;
    }
  }

  const counts = await pool.request().query(`
    SELECT 'students' as tabla, COUNT(*) as total FROM students
    UNION ALL SELECT 'subjects', COUNT(*) FROM subjects
    UNION ALL SELECT 'topics', COUNT(*) FROM topics
    UNION ALL SELECT 'teachers', COUNT(*) FROM teachers
    UNION ALL SELECT 'teacher_assignments', COUNT(*) FROM teacher_assignments
  `);
  console.log(counts.recordset);

  await pool.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
