import { getOne, run } from '@/src/database/db';

const now = () => new Date().toISOString();
const nextId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type Estado = 'entendio' | 'parcial' | 'no_entendio';

export async function saveFeedback(args: {
  question_id: string;
  student_id: string;
  estado_comprension: Estado;
  comentario: string;
}) {
  const valid = ['entendio', 'parcial', 'no_entendio'];
  if (!valid.includes(args.estado_comprension)) {
    throw new Error('estado_comprension inválido');
  }

  const existing = await getOne<{ id: string }>(
    'SELECT id FROM feedback WHERE question_id = ? AND student_id = ? LIMIT 1',
    [args.question_id, args.student_id]
  );

  let feedbackId: string;
  let operacion: 'insert' | 'update';

  if (existing) {
    feedbackId = existing.id;
    operacion = 'update';
    await run(
      'UPDATE feedback SET estado_comprension = ?, comentario = ?, created_at = ? WHERE id = ?',
      [args.estado_comprension, args.comentario, now(), feedbackId]
    );
  } else {
    feedbackId = nextId();
    operacion = 'insert';
    await run(
      'INSERT INTO feedback (id, question_id, student_id, estado_comprension, comentario, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [feedbackId, args.question_id, args.student_id, args.estado_comprension, args.comentario, now()]
    );
  }

  await run('UPDATE question_students SET status = ? WHERE question_id = ? AND student_id = ?', [
    'retroalimentada',
    args.question_id,
    args.student_id,
  ]);

  const queueId = nextId();
  await run(
    'INSERT INTO sync_queue (id, tabla, registro_id, operacion, datos, intentos, created_at, proximo_intento) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [
      queueId,
      'feedback',
      feedbackId,
      operacion,
      JSON.stringify({
        question_id: args.question_id,
        student_id: args.student_id,
        estado_comprension: args.estado_comprension,
        comentario: args.comentario,
      }),
      0,
      now(),
      now(),
    ]
  );
}
