const { getPool } = require('../db/connection');

function makeLocalId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

module.exports = async function (context, req) {
  context.log('PolIAyuda ask function called.');

  const apiKey = process.env.GEMINI_API_KEY;
  const pregunta = req.body?.pregunta || req.query?.pregunta || '';
  const tema = req.body?.tema || req.query?.tema || 'Tema no especificado';
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
  let usedModel = models[0];
  const contextData = req.body?.context || {};

  if (!pregunta.trim()) {
    context.res = {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
      body: { error: 'La pregunta es requerida' },
    };
    return;
  }

  const fallbackAnswer = `Idea clave:
Tu pregunta fue: "${pregunta}". Para responderla dentro del tema "${tema}", identifica primero qué dato o concepto específico necesitas resolver.

Paso a paso:
1. Lee exactamente qué está preguntando el ejercicio o duda.
2. Ubica el concepto del tema "${tema}" que aplica.
3. Si hay una operación o procedimiento, resuélvelo paso a paso usando los datos de la pregunta.
4. Verifica que la respuesta final sí conteste: "${pregunta}".

Ejemplo:
Si la pregunta pide factorizar una expresión concreta, no basta explicar qué es factorizar: hay que tomar esa expresión, buscar factores comunes o números que cumplan la condición, y escribir el resultado factorizado.

Error común:
Responder solo con una definición general del tema sin atender los datos específicos de la pregunta del alumno.

Recomendación:
Vuelve a escribir la pregunta en tus propias palabras y confirma que cada paso de la solución responde directamente a esa duda.`;

  let fuente = 'azure_function_fallback';
  let respuestaIa = fallbackAnswer;
  let geminiError = null;

  async function saveToAzureSql(fuenteReal, respuestaReal, localContext) {
    const startMs = Date.now();
    let persisted = false;
    let remoteQuestionId = null;
    let remoteAnswerId = null;

    try {
      const pool = await getPool();
      const questionLocalId = localContext?.localQuestionId || makeLocalId('question');
      const answerLocalId = localContext?.localAnswerId || makeLocalId('answer');

      const questionResult = await pool
        .request()
        .input('local_id', questionLocalId)
        .input('pregunta', pregunta)
        .input('respuesta_local', respuestaReal)
        .query(`
          INSERT INTO questions (local_id, pregunta, respuesta_local)
          OUTPUT INSERTED.id
          VALUES (@local_id, @pregunta, @respuesta_local)
        `);

      remoteQuestionId = questionResult.recordset[0]?.id;

      if (remoteQuestionId) {
        const answerResult = await pool
          .request()
          .input('local_id', answerLocalId)
          .input('question_id', remoteQuestionId)
          .input('respuesta', respuestaReal)
          .input('fuente', fuenteReal)
          .input('modelo', usedModel)
          .input('latencia_ms', Date.now() - startMs)
          .query(`
            INSERT INTO question_answers (local_id, question_id, respuesta, fuente, modelo, latencia_ms)
            OUTPUT INSERTED.id
            VALUES (@local_id, @question_id, @respuesta, @fuente, @modelo, @latencia_ms)
          `);

        remoteAnswerId = answerResult.recordset[0]?.id;
      }

      persisted = true;
      context.log('Azure SQL write succeeded:', {
        remoteQuestionId,
        remoteAnswerId,
        latencyMs: Date.now() - startMs,
      });
    } catch (err) {
      context.log('Azure SQL write error (non-blocking):', err.message || err);
    }

    return { persisted, remoteQuestionId, remoteAnswerId };
  }

  if (!apiKey) {
    context.log('GEMINI_API_KEY is not configured. Returning online fallback.');

    const { persisted } = await saveToAzureSql(
      'azure_function_fallback',
      fallbackAnswer,
      contextData
    );

    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: {
        tipo_respuesta: 'online',
        fuente: 'azure_function_fallback',
        tema,
        pregunta,
        respuesta_ia: fallbackAnswer,
        created_at: new Date().toISOString(),
        persisted,
        gemini_error: 'GEMINI_API_KEY is not configured',
      },
    };
    return;
  }

  const prompt = `
Eres PolIAyuda, un tutor educativo para estudiantes de nivel medio superior del IPN.

INSTRUCCIONES IMPORTANTES:
- Responde SOLO en español.
- No saludes.
- No uses frases como "Draft", "borrador" o "Spanish".
- No uses Markdown complicado.
- No inventes datos personales.
- Sé claro, breve y útil para un estudiante de 1.º o 2.º semestre.
- NO des una explicación genérica del tema.
- DEBES responder directamente la pregunta exacta del alumno.
- Si la pregunta incluye números, una expresión, un caso o un ejercicio, resuélvelo usando esos datos.
- Si falta información para resolver, di exactamente qué dato falta y da una guía parcial.
- La respuesta debe mencionar o reformular la pregunta del alumno para demostrar que la entendiste.

Tema o materia relacionada:
${tema}

Pregunta exacta del estudiante:
"""${pregunta}"""

Responde exactamente con este formato:

Idea clave:
[responde la idea principal aplicada directamente a la pregunta del alumno]

Paso a paso:
[resuelve o explica la pregunta concreta, no solo el tema general]

Ejemplo:
[da un ejemplo relacionado con la pregunta concreta del alumno]

Error común:
[menciona un error frecuente relacionado con esta pregunta específica]

Recomendación:
[da un consejo final breve para que el alumno pueda avanzar]
`;

  try {
    for (const model of models) {
      usedModel = model;
      const geminiResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1200,
            },
          }),
        }
      );

      if (!geminiResponse.ok) {
        const errorText = await geminiResponse.text();
        geminiError = `${model}: ${errorText}`;
        context.log('Gemini error:', geminiError);
        continue;
      }

      const data = await geminiResponse.json();
      const geminiText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

      if (geminiText.trim()) {
        fuente = `gemini:${model}`;
        respuestaIa = geminiText.trim();
        geminiError = null;
        break;
      }

      geminiError = `${model}: empty_response`;
    }

    const { persisted, remoteQuestionId, remoteAnswerId } = await saveToAzureSql(
      fuente,
      respuestaIa,
      contextData
    );

    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: {
        tipo_respuesta: 'online',
        fuente,
        tema,
        pregunta,
        respuesta_ia: respuestaIa,
        created_at: new Date().toISOString(),
        persisted,
        remote_question_id: remoteQuestionId,
        remote_answer_id: remoteAnswerId,
        gemini_error: geminiError,
      },
    };
  } catch (error) {
    context.log('Unexpected error:', error);
    geminiError = error.message || 'unexpected_error';

    const { persisted } = await saveToAzureSql(
      'azure_function_fallback',
      fallbackAnswer,
      contextData
    );

    context.res = {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: {
        tipo_respuesta: 'online',
        fuente: 'azure_function_fallback',
        tema,
        pregunta,
        respuesta_ia: fallbackAnswer,
        created_at: new Date().toISOString(),
        persisted,
        gemini_error: geminiError,
      },
    };
  }
};
