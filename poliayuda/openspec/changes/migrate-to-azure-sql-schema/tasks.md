# Tasks: Migrate to Azure SQL Schema

## Review Workload Forecast

| Field | Value |
|-------|-------|
| Estimated changed lines | ~520-560 across 13 files (4 new, 9 modified) |
| 400-line budget risk | High |
| Chained PRs recommended | Yes |
| Suggested split | PR 1: SQLite schema+types (~160) → PR 2: Client services+seed (~65) → PR 3: Azure SQL backend (~270) → PR 4: Cleanup+scripts (~55) |
| Delivery strategy | ask-on-risk |
| Chain strategy | size:exception (maintainer-approved) |

Decision needed before apply: Resolved — size:exception approved
Chained PRs recommended: Yes (overridden by maintainer approval)
Chain strategy: size:exception
400-line budget risk: High (accepted)

### Suggested Work Units

| Unit | Goal | Likely PR | Base | Notes |
|------|------|-----------|------|-------|
| 1 | Complete SQLite schema + types + migrations | PR 1 | main | Autonomous: adds tables, indexes, migration runner, model types |
| 2 | Wire question_answers, seed, sync enqueue | PR 2 | PR 1 | Depends on Unit 1 types/schema; updates questionService, feedbackService, aiService, seed |
| 3 | Azure SQL backend replace Dataverse | PR 3 | main (independent) | New connection.js + init.sql; rewrite ask/index.js; separate runtime |
| 4 | Env docs + schema deployment script | PR 4 | main (independent) | .env.example update, local.settings.example.json, create-azure-sql-schema.ps1 |

## Phase 1: SQLite Foundation

- [x] 1.1 Add `schema_migrations` table and migration bootstrap DDL to `src/database/schema.ts#createTables()`
- [x] 1.2 Add `question_answers`, `faq_subjects`, `faq_topics`, `sync_queue`, `sync_mappings` CREATE TABLE IF NOT EXISTS DDL to `src/database/schema.ts` — preserve all existing base tables unchanged
- [x] 1.3 Add `answer_count INTEGER NOT NULL DEFAULT 0` column to `questions` table in `src/database/schema.ts`
- [x] 1.4 Add 5 new indexes in `src/database/schema.ts`: `idx_question_answers_question`, `idx_faq_subjects_faq`, `idx_faq_topics_faq`, `idx_sync_queue_proximo`, `idx_sync_mappings_local`
- [x] 1.5 Add `runMigrations()` helper to `src/database/db.ts` — check `schema_migrations` version, apply pending migrations in order, keep existing `getDb`, `run`, `getOne`, `getAll`, `withTransaction`
- [x] 1.6 Add TypeScript types to `src/data/models.ts`: `QuestionAnswer`, `FaqSubject`, `FaqTopic`, `SyncQueue`, `SyncMapping`, `SchemaMigration`
- [x] 1.7 Verify: `npm run lint`; manual Expo startup confirms all 17 tables + indexes exist via SQLite inspection

## Phase 2: Client Service Updates

- [x] 2.1 Update `src/services/questionService.ts#createQuestionWithRelations()` — insert `question_answers` row and enqueue `sync_queue` (`insert` operation) on successful online answer
- [x] 2.2 Update `src/database/seed.ts` — seed `question_answers` rows for existing seed questions that have `respuesta_ia`; seed `sync_queue` entries for seed questions and feedback
- [x] 2.3 Extend `AiAnswer` type and `AskAiArgs` in `src/services/aiService.ts` — accept optional `context` field (`localQuestionId`, `studentId`, `subjectId`, `topicId`) without breaking existing contract
- [x] 2.4 Update `src/services/feedbackService.ts#saveFeedback()` — enqueue feedback insert/update in `sync_queue` after successful save
- [x] 2.5 Add seed FAQ relations in `src/database/seed.ts` — insert `faq_subjects` and `faq_topics` rows for existing FAQ entries mapped to relevant subjects/topics
- [x] 2.6 Verify: `npm run lint`; manual question/answer flow creates `question_answers` and `sync_queue` rows

## Phase 3: Azure SQL Backend

- [x] 3.1 Create `azure-func/db/connection.js` — export `getPool()` using `mssql` ConnectionPool from `AZURE_SQL_CONNECTION_STRING` app setting; fail fast on missing config with logged error, never expose secret in response
- [x] 3.2 Create `azure-func/schema/init.sql` — Azure SQL DDL for 11 entity tables mirroring local schema with `NVARCHAR`, `INT IDENTITY` PKs, `DATETIME2`, FK constraints; exclude `sync_queue` and `schema_migrations` (local-only)
- [x] 3.3 Replace `saveToDataverse()` in `azure-func/ask/index.js` with `saveToAzureSql()` — insert question + answer rows via pool; fire-and-forget, never break response on SQL failure, log outcome
- [x] 3.4 Remove Dataverse-specific config reads (`DATAVERSE_URL`, `IDENTITY_ENDPOINT`, `IDENTITY_HEADER`) and the `saveToDataverse` function body from `azure-func/ask/index.js`
- [x] 3.5 Create `azure-func/local.settings.example.json` with placeholder keys: `GEMINI_API_KEY`, `AZURE_SQL_CONNECTION_STRING`
- [x] 3.6 Verify: local Azure Function run with mock SQL config confirms persistence attempt is logged; `npm run lint` from app workspace

## Phase 4: Cleanup and Documentation

- [x] 4.1 Update `.env.example` — clarify no SQL secrets belong here; keep only `EXPO_PUBLIC_POLIAYUDA_ASK_URL`
- [x] 4.2 Create `scripts/create-azure-sql-schema.ps1` — runs `init.sql` against target Azure SQL server/database using `Invoke-SqlCmd`; mark `scripts/create-dataverse-schema.ps1` as legacy in header comment
- [x] 4.3 Verify: `npm run lint` final pass; manual evidence per spec scenarios (tables, indexes, FKs, migration tracking, Azure SQL write, Dataverse non-use)
