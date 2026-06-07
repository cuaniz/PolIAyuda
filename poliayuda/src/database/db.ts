import * as SQLite from 'expo-sqlite';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('poliayuda.db');
  }
  const db = await dbPromise;
  await db.execAsync('PRAGMA foreign_keys = ON;');
  return db;
}

export async function run(sql: string, params: SQLite.SQLiteBindParams = []) {
  const db = await getDb();
  return db.runAsync(sql, params);
}

export async function getOne<T>(sql: string, params: SQLite.SQLiteBindParams = []) {
  const db = await getDb();
  return db.getFirstAsync<T>(sql, params);
}

export async function getAll<T>(sql: string, params: SQLite.SQLiteBindParams = []) {
  const db = await getDb();
  return db.getAllAsync<T>(sql, params);
}

export async function withTransaction<T>(callback: (db: SQLite.SQLiteDatabase) => Promise<T>) {
  const db = await getDb();
  let result: T | undefined;

  await db.withTransactionAsync(async () => {
    result = await callback(db);
  });

  return result as T;
}

interface Migration {
  version: number;
  descripcion: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [];

export async function runMigrations() {
  const db = await getDb();

  const row = await db.getFirstAsync<{ count: number }>(
    "SELECT COUNT(*) as count FROM sqlite_master WHERE type='table' AND name='schema_migrations'"
  );
  if (!row || row.count === 0) return;

  const last = await db.getFirstAsync<{ version: number }>(
    'SELECT MAX(version) as version FROM schema_migrations'
  );
  const currentVersion = last?.version ?? 0;

  const pending = MIGRATIONS.filter((m) => m.version > currentVersion).sort((a, b) => a.version - b.version);

  for (const migration of pending) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(migration.sql);
      await db.runAsync(
        'INSERT INTO schema_migrations (version, descripcion, applied_at) VALUES (?, ?, ?)',
        [migration.version, migration.descripcion, new Date().toISOString()]
      );
    });
  }
}
