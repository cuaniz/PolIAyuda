import { readFileSync } from 'fs';

import { getDb } from '@/src/database/db';

type JsonTopicInput = {
  nombre?: string;
  contenido?: string;
  ejemplo?: string;
  errores?: string;
  guia?: string;
  contenido_local?: string;
  ejemplo_local?: string;
  errores_comunes?: string;
  guia_emergencia?: string;
};

type JsonSubjectInput = {
  nombre?: string;
  semestre?: number;
  temas?: JsonTopicInput[];
};

type JsonPayload = {
  materias?: JsonSubjectInput[];
};

const DEFAULTS = {
  contenido_local: 'Contenido no disponible',
  ejemplo_local: 'Ejemplo no disponible',
  errores_comunes: 'Sin errores definidos',
  guia_emergencia: 'Revisa teoría base',
};

const normalizeText = (value: unknown) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const normalizeSemester = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const createId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export async function importDataFromJson(data: JsonPayload) {
  const materias = Array.isArray(data?.materias) ? data.materias : [];
  const db = await getDb();
  let subjectsInserted = 0;
  let topicsInserted = 0;

  await db.withTransactionAsync(async () => {
    const subjectCache = new Map<string, string>();

    for (const materia of materias) {
      const nombre = normalizeText(materia?.nombre);
      const semestre = normalizeSemester(materia?.semestre);
      if (!nombre || semestre === null) continue;

      const subjectKey = `${nombre}|${semestre}`;
      let subjectId = subjectCache.get(subjectKey);

      if (!subjectId) {
        const existing = await db.getFirstAsync<{ id: string }>(
          'SELECT id FROM subjects WHERE nombre = ? AND semestre = ? LIMIT 1',
          [nombre, semestre]
        );
        if (existing?.id) {
          subjectId = existing.id;
        } else {
          subjectId = createId('sub');
          await db.runAsync('INSERT INTO subjects (id, nombre, semestre) VALUES (?, ?, ?)', [
            subjectId,
            nombre,
            semestre,
          ]);
          subjectsInserted += 1;
        }
        subjectCache.set(subjectKey, subjectId);
      }

      const temas = Array.isArray(materia?.temas) ? materia.temas : [];
      for (const tema of temas) {
        const nombreTema = normalizeText(tema?.nombre);
        if (!nombreTema) continue;

        const existingTopic = await db.getFirstAsync<{ id: string }>(
          'SELECT id FROM topics WHERE subject_id = ? AND nombre = ? LIMIT 1',
          [subjectId, nombreTema]
        );
        if (existingTopic?.id) continue;

        const contenidoLocal =
          normalizeText(tema?.contenido_local ?? tema?.contenido) ?? DEFAULTS.contenido_local;
        const ejemploLocal =
          normalizeText(tema?.ejemplo_local ?? tema?.ejemplo) ?? DEFAULTS.ejemplo_local;
        const erroresComunes =
          normalizeText(tema?.errores_comunes ?? tema?.errores) ?? DEFAULTS.errores_comunes;
        const guiaEmergencia =
          normalizeText(tema?.guia_emergencia ?? tema?.guia) ?? DEFAULTS.guia_emergencia;

        await db.runAsync(
          'INSERT INTO topics (id, subject_id, nombre, contenido_local, ejemplo_local, errores_comunes, guia_emergencia) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            createId('top'),
            subjectId,
            nombreTema,
            contenidoLocal,
            ejemploLocal,
            erroresComunes,
            guiaEmergencia,
          ]
        );
        topicsInserted += 1;
      }
    }
  });

  console.log(
    `Materias insertadas: ${subjectsInserted} | Temas insertados: ${topicsInserted}`
  );

  return { subjectsInserted, topicsInserted };
}

export async function importFromFile(path: string) {
  const raw = readFileSync(path, 'utf-8');
  const parsed = JSON.parse(raw) as JsonPayload;
  return importDataFromJson(parsed);
}
