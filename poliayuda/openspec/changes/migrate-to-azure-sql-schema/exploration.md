# Exploration: Migrate from Dataverse to Azure SQL Schema

## Current State

### Local SQLite (Expo app)

The app uses **`expo-sqlite`** (`poliayuda.db`) with `PRAGMA foreign_keys = ON`. All data is local-only — there is no sync layer to any remote database from the client.

**Existing SQLite tables (10):**

| Table | Purpose | Key Columns |
|---|---|---|
| `students` | Student profiles | id, boleta (unique), nombre, semestre, grupo, turno, created_at |
| `teachers` | Teacher profiles | id, numero_empleado (unique), nombre, created_at |
| `subjects` | Academic subjects | id, nombre, semestre |
| `topics` | Subject topics with local content | id, subject_id→subjects, nombre, contenido_local, ejemplo_local, errores_comunes, guia_emergencia |
| `questions` | Student questions + AI answers | id, pregunta, respuesta_local, respuesta_ia, created_at, synced_at |
| `question_students` | Question↔Student junction | id, question_id→questions, student_id→students, status, tipo_respuesta |
| `question_subjects` | Question↔Subject junction | id, question_id→questions, subject_id→subjects |
| `question_topics` | Question↔Topic junction | id, question_id→questions, topic_id→topics |
| `feedback` | Student comprehension feedback | id, question_id→questions, student_id→students, estado_comprension, comentario, created_at |
| `teacher_assignments` | Teacher↔Subject assignments | id, teacher_id→teachers, subject_id→subjects, semestre, grupo, turno |
| `faq` | FAQ entries | id, audiencia, categoria, pregunta, respuesta |

**Existing indexes:** `idx_subjects_semestre`, `idx_topics_subject`, `idx_qs_student_question`, `idx_qsub_question_subject`, `idx_qtop_question_topic`, `idx_feedback_question_student`.

**Data layer pattern:** `src/database/db.ts` exposes `getDb()`, `run()`, `getOne()`, `getAll()`, `withTransaction()`. All services import these helpers and write raw SQL. The `createTables()` function in `schema.ts` is called once at startup in `app-state.tsx`.

### Azure Function (Backend)

- **One function:** `azure-func/ask/index.js`
- **Flow:** Receives `{pregunta, tema}` → calls Gemini API → returns `{tipo_respuesta, fuente, tema, pregunta, respuesta_ia, created_at}`.
- **Dataverse write:** On every request (success or fallback), uses Managed Identity to get a Dataverse token and POSTs to `payu_poliayudainteraction` as fire-and-forget. Never breaks the response if Dataverse fails.
- **Dataverse schema:** Single flat table `payu_poliayudainteraction` with columns: `payu_pregunta`, `payu_preguntacompleta`, `payu_respuesta`, `payu_fuente`, `payu_tiporespuesta`, `payu_tema`, `payu_materia`, `payu_semestre`, `payu_grupo`, `payu_turno`, `payu_rolusuario`, `payu_modeloia`, `payu_feedback`, `payu_status`, `payu_appcreatedat`, `payu_latencymis`, `payu_offlinefallback`, `payu_metadatajson`.

### Current Data Flow

```
[App] → createQuestionWithRelations() → SQLite (local-first)
[App] → askOnlineAi() → Azure Function → Gemini
[Azure Function] → Dataverse payu_poliayudainteraction (fire-and-forget, no app feedback)
```

There is **no data flowing back from Dataverse to the app**. Dataverse is write-only analytics. The app's `synced_at` column on `questions` merely records *when* the online answer was received, not any sync to a server.

### Scripts

- `scripts/create-dataverse-schema.ps1` — creates publisher, solution, table, and columns in Dataverse via Web API.
- `scripts/register-managed-identity.ps1` — registers the Azure Function's Managed Identity as an Application User in Dataverse with admin role.
- `scripts/reset-project.js` — resets the Expo project (irrelevant to this change).

## Affected Areas

- `src/database/schema.ts` — will need new tables (question_answers, faq_subjects, faq_topics, sync_queue, sync_mappings, schema_migrations) and index additions.
- `src/database/db.ts` — needs schema_migrations bootstrap check; may need migration runner.
- `src/database/seed.ts` — may need updates if seed data references new tables.
- `src/data/models.ts` — needs new TypeScript types for new tables.
- `src/services/questionService.ts` — needs to write to `question_answers` if adopted; may need sync-queue enqueue on create.
- `src/services/feedbackService.ts` — may need sync-queue enqueue on feedback save.
- `src/services/aiService.ts` — response shape may change if backend returns Azure SQL identifiers.
- `azure-func/ask/index.js` — **primary change target**: replace Dataverse `saveToDataverse()` with Azure SQL persistence.
- `azure-func/` — needs new configuration for Azure SQL connection (connection string), may need a `host.json` or `local.settings.json` additions.
- `scripts/create-dataverse-schema.ps1` — becomes legacy; Azure SQL schema script replaces it.
- `scripts/register-managed-identity.ps1` — may need update or replacement for Azure SQL access.
- `src/state/app-state.tsx` — currently calls `createTables()` + `seedDatabase()` on init; needs migration-aware startup if schema evolves.
- App services overall — no sync logic exists today; adding `sync_queue` and `sync_mappings` is new infrastructure.

## Approaches

### 1. Minimal Swap (Azure Function writes to Azure SQL instead of Dataverse)

- **Description:** Replace the `saveToDataverse()` function in the Azure Function with an Azure SQL insert. The local SQLite schema stays as-is. No sync queue or migration tables needed locally.
- **Pros:** Smallest change scope; no client code changes; Azure SQL becomes the analytics store replacing Dataverse flat table.
- **Cons:** App still has no way to pull data from Azure SQL; no offline-to-online sync for questions/feedback created offline; local `synced_at` stays underutilized.
- **Effort:** Low

### 2. Full Schema + Sync Infrastructure (Recommended)

- **Description:** Add all approved extra tables to SQLite. Add `schema_migrations` for versioned local schema evolution. Add `sync_queue` and `sync_mappings` for future offline-to-online sync. Add `question_answers` for AI answer metadata normalization. Add `faq_subjects` and `faq_topics` for FAQ categorization. Add `turno` to `teacher_assignments`. Replace Dataverse with Azure SQL on the backend. The Azure Function writes to Azure SQL with proper relational tables.
- **Pros:** Full preparation for two-way sync; clean separation of AI answer metadata; FAQ becomes filterable; migration-safe schema updates; teacher_assignments gets turno for proper matching (already used in queries via student.turno).
- **Cons:** More surface area to implement; sync_queue/sync_mappings require a sync service that doesn't exist yet.
- **Effort:** Medium

### 3. Overengineered (micro-ORM, change data capture, etc.)

- **Description:** Add an ORM, event sourcing, or full change-data-capture pipeline.
- **Pros:** Future-proof for complex scenarios.
- **Cons:** Massive overengineering for a hackathon/early-stage project; no test infrastructure; violates YAGNI.
- **Effort:** High (rejected)

## Recommendation

**Approach 2 — Full Schema + Sync Infrastructure.**

The approved extra tables are all justified:

| New Table | Justification |
|---|---|
| `question_answers` | Currently `questions.respuesta_ia` conflates the AI response text with the question record. A separate table allows multiple answer attempts, tracks fuente/modelo/latencia per answer, and matches what the Azure Function already returns. The `questions` table can keep `respuesta_local` for offline fallback, while linking to `question_answers` for online answers. |
| `faq_subjects` | FAQ has `audiencia` and `categoria` but no subject filter. Adding this junction lets teachers find FAQs relevant to their assigned subjects. |
| `faq_topics` | Same rationale as `faq_subjects` — topical FAQ filtering. |
| `sync_queue` | Essential for offline-first sync. When the app creates data offline (questions, feedback), it enqueues a sync operation. When online, a future sync service processes the queue. No sync is possible without this. |
| `sync_mappings` | Maps local UUIDs to server-side IDs after sync — critical for idempotent two-way sync. Without it, re-syncing creates duplicates. |
| `schema_migrations` | Version-controlled local schema changes. Without it, schema evolution requires wiping the database. This is standard practice for any app that will ship to users. |

**Additional schema call-out — `turno` on `teacher_assignments`:** The current `teacher_assignments` already has `turno` as a column. The user's requirement mentions "consider adding `turno`" — it is **already present**. No schema change needed here, just confirmation that existing queries and seed data correctly use it (they do).

**`teacher_assignments` does NOT need `turno` added** — it already has it. Marked as "already satisfied, no action needed."

## Proposed Tables for Review

### SQLite — Final Table Set

**Required (existing, preserved):**

1. `students` — unchanged
2. `teachers` — unchanged
3. `subjects` — unchanged
4. `topics` — unchanged
5. `questions` — add `answer_count INTEGER NOT NULL DEFAULT 0` (denormalized count for query performance)
6. `question_students` — unchanged
7. `question_subjects` — unchanged
8. `question_topics` — unchanged
9. `feedback` — unchanged
10. `teacher_assignments` — unchanged (turno already exists)
11. `faq` — unchanged

**Approved additions:**

12. `question_answers` — `id TEXT PK, question_id TEXT NOT NULL → questions, respuesta TEXT NOT NULL, fuente TEXT NOT NULL DEFAULT 'local', modelo TEXT, latencia_ms INTEGER, created_at TEXT NOT NULL, synced_at TEXT`
13. `faq_subjects` — `id TEXT PK, faq_id TEXT NOT NULL → faq, subject_id TEXT NOT NULL → subjects`
14. `faq_topics` — `id TEXT PK, faq_id TEXT NOT NULL → faq, topic_id TEXT NOT NULL → topics`
15. `sync_queue` — `id TEXT PK, tabla TEXT NOT NULL, registro_id TEXT NOT NULL, operacion TEXT NOT NULL CHECK(operacion IN ('insert','update','delete')), datos TEXT NOT NULL, intentos INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, proximo_intento TEXT NOT NULL`
16. `sync_mappings` — `id TEXT PK, tabla TEXT NOT NULL, local_id TEXT NOT NULL, remoto_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(tabla, local_id)`
17. `schema_migrations` — `version INTEGER PK, descripcion TEXT NOT NULL, applied_at TEXT NOT NULL`

**Required indexes (preserved):**

- `idx_qs_student_question ON question_students(student_id, question_id)`
- `idx_qsub_question_subject ON question_subjects(question_id, subject_id)`
- `idx_qtop_question_topic ON question_topics(question_id, topic_id)`
- `idx_feedback_question_student ON feedback(question_id, student_id)`

**Additional indexes (new):**

- `idx_question_answers_question ON question_answers(question_id)`
- `idx_faq_subjects_faq ON faq_subjects(faq_id, subject_id)`
- `idx_faq_topics_faq ON faq_topics(faq_id, topic_id)`
- `idx_sync_queue_proximo ON sync_queue(proximo_intento)`
- `idx_sync_mappings_local ON sync_mappings(tabla, local_id)`

### Azure SQL — Table Set

Mirror the SQLite structure with these adjustments:
- Use `NVARCHAR` for text columns, `INT` for integers, `DATETIME2` for timestamps
- Use `UNIQUEIDENTIFIER` or `INT IDENTITY` for PKs (pick one; recommend `INT IDENTITY` for simplicity with `sync_mappings` bridging local UUIDs)
- Add `created_at DATETIME2 NOT NULL DEFAULT GETUTCDATE()` and `updated_at DATETIME2` audit columns on all tables
- Add `deleted_at DATETIME2` soft-delete column on user-facing tables (students, teachers, questions, feedback) for future audit needs
- The `sync_queue` stays SQLite-only (it's the outbox pattern client-side)
- The `schema_migrations` stays SQLite-only (local concern)

### Backend Path Proposal

```
poliayuda/
├── azure-func/
│   ├── ask/
│   │   └── index.js           ← modify: replace saveToDataverse with Azure SQL write
│   ├── db/
│   │   └── connection.js      ← NEW: Azure SQL connection pool (mssql/tedious)
│   ├── schema/
│   │   └── init.sql           ← NEW: Azure SQL DDL for all tables
│   └── host.json
├── scripts/
│   ├── create-azure-sql-schema.ps1  ← NEW: replaces create-dataverse-schema.ps1
│   └── register-managed-identity.ps1  ← update scope for Azure SQL
└── src/
    └── database/
        ├── schema.ts          ← modify: add new tables, indexes, migrations
        ├── db.ts              ← modify: add migration runner
        └── seed.ts            ← modify: seed new tables if needed
```

## Risks

1. **No sync service exists yet.** Adding `sync_queue` and `sync_mappings` defines the schema for future sync but doesn't implement it. The app will still work offline-first with local data only. The sync service is a separate change worth proposing after this schema migration.

2. **`questions.respuesta_ia` data migration.** The current `questions` table stores `respuesta_ia` directly. After adding `question_answers`, existing data in `respuesta_ia` should be migrated to a `question_answers` row. The migration runner needs a step for this. The column can then be kept as a denormalized cache or dropped in a later migration.

3. **Seed data assumes old schema.** `seed.ts` inserts into `respuesta_ia` on the `questions` table. After the schema change, seed data should also insert into `question_answers`. This is a one-time update to `seed.ts`.

4. **Azure SQL connection from Azure Function.** Managed Identity works for Azure SQL, but the connection configuration (connection string, firewall rules) is new infrastructure. The Azure Function needs `AZURE_SQL_CONNECTION_STRING` as an app setting. Managed Identity authentication to Azure SQL requires enabling on both sides.

5. **Dataverse write becomes dead code.** The `saveToDataverse()` function and all Dataverse-related env vars (`DATAVERSE_URL`, `IDENTITY_ENDPOINT`, `IDENTITY_HEADER`) become unused. They should be removed cleanly, not left as dead code.

6. **`answer_count` denormalization.** Adding `answer_count` to `questions` requires updating it atomically when `question_answers` rows are inserted. Since all writes go through `withTransaction()`, this is safe but must be implemented correctly.

7. **No test coverage.** The project has no test runner. Any schema change relies on manual verification. The `lint` command exists but doesn't catch logic errors. Consider at least integration testing the migration before shipping.

8. **Expo SQLite `execAsync` batch.** The current `createTables()` runs all DDL as one big `execAsync()` call. Adding `schema_migrations` requires a migration runner that checks applied versions and runs new migrations individually. This is a new pattern in `db.ts`.

## Ready for Proposal

**Yes.** The exploration is complete. The schema is well-understood, the Dataverse dependency is isolated to `azure-func/ask/index.js`, and the SQLite schema changes are additive (no breaking changes to existing tables, only new tables + one column on `questions`).

**Recommended next step:** Run `sdd-propose` to define the formal change proposal with scope (SQLite schema migration + Azure SQL schema + Azure Function rewrite), rollback plan (keep Dataverse script as legacy, old schema works if migration fails), and acceptance criteria.

**Note for the proposal:** The `questions.respuesta_ia` → `question_answers` migration should be a separate migration step within the same change, not a separate SDD change, because it's a direct consequence of adding the new table.