# Design: Migrate to Azure SQL Schema

## Technical Approach

Implement the approved full-schema path while keeping the app local-first. `src/database/schema.ts#createTables()` remains the SQLite startup contract, enables `PRAGMA foreign_keys = ON`, creates the complete table/index set, and delegates existing-database evolution to versioned migrations. The Azure Function remains the only cloud boundary: the Expo client never receives Azure SQL credentials.

## Architecture Decisions

| Area | Decision | Rationale |
|------|----------|-----------|
| Local schema | Preserve base tables, keep `questions.respuesta_ia` as compatibility/cache, add `question_answers`, `faq_subjects`, `faq_topics`, `sync_queue`, `sync_mappings`, `schema_migrations`. | Meets specs without breaking current queries/UI in one hackathon iteration. |
| Migrations | Add a small migration runner in `db.ts`; keep fresh DDL in `schema.ts`; for risky local dev/demo data, document a safe reset fallback. | Expo SQLite supports `execAsync`, `runAsync`, and transactions; migrations avoid blind wipes, reset is acceptable only for hackathon/demo recovery. |
| Cloud schema | Add `azure-func/schema/init.sql` as Azure SQL DDL source; optional `scripts/apply-azure-sql-schema.ps1` runs it later. | Keeps Azure SQL schema near the function and separates design/code from provisioning. |
| Active backend writer | Replace `saveToDataverse()` with `saveToAzureSql()` using a shared `azure-func/db/connection.js` pool. | Removes Dataverse from the active path while preserving “persistence failure must not break answer response.” |
| Secrets | Expo uses only `EXPO_PUBLIC_POLIAYUDA_ASK_URL`; SQL config lives in Function app settings and `azure-func/local.settings.example.json` placeholders. | Prevents client-side SQL secrets. |

## Data Flow

```text
Offline: App -> questionService -> SQLite questions/relations/sync_queue -> local answer

Online:  App -> askOnlineAi(context) -> Azure Function -> Gemini
             -> saveToAzureSql(question + answer + metadata)
             -> response -> SQLite questions/relations/question_answers
```

`questionService.createQuestionWithRelations()` should pass non-secret context (`pregunta`, `tema`, local student/subject/topic ids/names if available) to `askOnlineAi()`. The function inserts normalized question/answer rows in Azure SQL when configured. If Gemini or SQL persistence fails, it returns the existing fallback response shape and logs the failure.

## File Changes

| File | Action | Description |
|------|--------|-------------|
| `src/database/schema.ts` | Modify | Final `CREATE TABLE IF NOT EXISTS` DDL, new indexes, `PRAGMA foreign_keys = ON`, migration bootstrap. |
| `src/database/db.ts` | Modify | Add `runMigrations()`/migration helpers using `schema_migrations`; keep `getDb`, `run`, `getOne`, `getAll`, `withTransaction`. |
| `src/database/seed.ts` | Modify | Seed `question_answers`; optionally seed FAQ relations. |
| `src/data/models.ts` | Modify | Add `QuestionAnswer`, `FaqSubject`, `FaqTopic`, `SyncQueue`, `SyncMapping`, `SchemaMigration`. |
| `src/services/questionService.ts` | Modify | Insert `question_answers`, enqueue future sync records, render latest answer with fallback. |
| `src/services/feedbackService.ts` | Modify | Enqueue feedback insert/update in `sync_queue`. |
| `src/services/aiService.ts` | Modify | Accept optional Azure SQL ids/persistence metadata without requiring them. |
| `azure-func/ask/index.js` | Modify | Remove Dataverse helper/env usage; call `saveToAzureSql()` fire-and-forget/safe-fail. |
| `azure-func/db/connection.js` | Create | Azure SQL connection pool from app settings. |
| `azure-func/schema/init.sql` | Create | Azure SQL relational schema mirroring app entities; excludes `sync_queue` and local `schema_migrations`. |
| `.env.example` | Modify | Keep public ask URL only; document no Expo SQL secrets. |
| `azure-func/local.settings.example.json` | Create | Placeholder names: `GEMINI_API_KEY`, `AZURE_SQL_CONNECTION_STRING`. |

## Interfaces / Contracts

`askOnlineAi()` request extends to `{ pregunta, tema, context?: { localQuestionId?, studentId?, subjectId?, topicId? } }`. Response keeps required fields and may add `{ persisted?: boolean, remote_question_id?: string | number, remote_answer_id?: string | number }`.

Azure SQL uses relational tables equivalent to local entities, SQL Server types (`NVARCHAR`, `INT IDENTITY` or `UNIQUEIDENTIFIER`, `DATETIME2`), FK constraints, and answer metadata separated from questions. `sync_queue` and `schema_migrations` remain local-only.

## Testing Strategy

| Layer | What to Verify | Approach |
|-------|----------------|----------|
| Static | App code quality | `npm run lint`. |
| Local DB | Tables, indexes, FKs, migrations | Manual Expo startup plus SQLite inspection; verify invalid FK insert fails. |
| Function | Azure SQL path and Dataverse non-use | Local Function run with app settings or mocked SQL config; inspect logs and SQL rows. |

No `npm test` or typecheck script exists.

## Migration / Rollout

Prefer additive migration: create `schema_migrations`, add approved tables/indexes, backfill existing `questions.respuesta_ia` into `question_answers`, and keep the old column. For hackathon/demo devices with incompatible partial schemas, document a guarded reset path rather than complex destructive migrations.

## Open Questions

None block implementation. Azure SQL server/database names and auth mode are required only for deployment/manual E2E verification.
