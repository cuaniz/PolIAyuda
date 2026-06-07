import { getAll, run } from '@/src/database/db';

type QueueRow = {
  id: string;
  tabla: string;
  registro_id: string;
  operacion: 'insert' | 'update' | 'delete';
  datos: string;
  intentos: number;
};

type SyncPushResult = {
  queue_id: string;
  tabla: string;
  success: boolean;
  remote_id?: number;
  error?: string;
};

let activeQueueSync: Promise<{ synced: number; failed: number }> | null = null;

function getSyncPushUrl() {
  const explicit = process.env.EXPO_PUBLIC_POLIAYUDA_SYNC_PUSH_URL?.trim();
  if (explicit) return explicit;

  const askUrl = process.env.EXPO_PUBLIC_POLIAYUDA_ASK_URL?.trim();
  if (!askUrl) return null;

  const parsed = new URL(askUrl);
  parsed.pathname = parsed.pathname.replace(/\/ask$/, '/sync/push');
  return parsed.toString();
}

export async function processSyncQueue(limit = 20) {
  if (activeQueueSync) return activeQueueSync;

  activeQueueSync = processSyncQueueInner(limit).finally(() => {
    activeQueueSync = null;
  });

  return activeQueueSync;
}

async function processSyncQueueInner(limit = 20) {
  const pushUrl = getSyncPushUrl();
  if (!pushUrl) return { synced: 0, failed: 0 };

  const rows = await getAll<QueueRow>(
    `SELECT id, tabla, registro_id, operacion, datos, intentos
     FROM sync_queue
     WHERE proximo_intento <= ?
     ORDER BY created_at ASC
     LIMIT ?`,
    [new Date().toISOString(), limit]
  );

  if (rows.length === 0) return { synced: 0, failed: 0 };

  const operations = rows.map((row) => ({
    queue_id: row.id,
    tabla: row.tabla,
    registro_id: row.registro_id,
    operacion: row.operacion,
    datos: JSON.parse(row.datos),
  }));

  let response: Response;
  try {
    response = await fetch(pushUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations }),
    });
  } catch {
    return { synced: 0, failed: rows.length };
  }

  if (!response.ok) {
    await Promise.all(
      rows.map((row) =>
        run(
          'UPDATE sync_queue SET intentos = intentos + 1, proximo_intento = ? WHERE id = ?',
          [new Date(Date.now() + 60_000).toISOString(), row.id]
        )
      )
    );
    return { synced: 0, failed: rows.length };
  }

  const payload = (await response.json()) as { results?: SyncPushResult[] };
  const results = payload.results ?? [];

  let synced = 0;
  let failed = 0;

  for (const row of rows) {
    const result = results.find((item) => item.queue_id === row.id);
    if (result?.success) {
      await run('DELETE FROM sync_queue WHERE id = ?', [row.id]);
      synced += 1;
    } else {
      await run('UPDATE sync_queue SET intentos = intentos + 1, proximo_intento = ? WHERE id = ?', [
        new Date(Date.now() + 60_000).toISOString(),
        row.id,
      ]);
      failed += 1;
    }
  }

  return { synced, failed };
}
