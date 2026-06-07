## Verification Report

**Change**: migrate-to-azure-sql-schema  
**Version**: 3 (runtime evidence re-run)  
**Mode**: Standard verify (strict TDD: false; no test runner configured)  
**Verified at**: 2026-05-24  
**Verdict**: **PASS WITH WARNINGS**

### Executive Summary

The requested verification commands all passed: `npm run lint`, `npm run verify:schema`, and `npm run verify:azure-func` exited `0`. The change satisfies the OpenSpec intent with reproducible local runtime evidence for SQLite schema constraints and Azure Function safe-failure behavior.

The remaining gap is deployment-bound, not a code failure: no Azure SQL resource or connection string was provided, so a real cloud write could not be executed. Because the Azure SQL DDL, Dataverse removal, secret handling, and safe-failure behavior are verified, this is classified as **WARNING / BLOCKED BY DEPLOYMENT**.

### Command Evidence

| Command | Exit code | Result | Evidence |
|---------|-----------|--------|----------|
| `npm run lint` | 0 | PASS | `expo lint` completed successfully; environment loaded `.env` and exported `EXPO_PUBLIC_POLIAYUDA_ASK_URL`. |
| `npm run verify:schema` | 0 | PASS | SQLite smoke verification completed `38/38 passed`. |
| `npm run verify:azure-func` | 0 | PASS | Azure Function safe-failure verification completed `18/18 passed`. |

No `npm test` or typecheck script exists in `package.json`; none was invented.

### Spec Compliance Summary

Specs were judged first, before design and task completion.

| Spec | Result | Summary |
|------|--------|---------|
| `local-relational-schema` | PASS | `verify:schema` proves 17 expected tables, 11 indexes, FK enforcement, sync operation CHECK constraint, duplicate mapping UNIQUE constraint, migration recording, and `questions.answer_count`. |
| `azure-sql-persistence` | PASS WITH WARNING | Active backend path uses Azure SQL code, Dataverse terms are absent from `ask/index.js`, secret handling is safe, missing SQL config fails safely, and DDL exists. Real Azure SQL write is blocked by missing deployed Azure SQL resource/connection string. |
| `sync-foundation` | PASS | `verify:schema` proves `sync_queue`, `sync_mappings`, allowed operation constraint, duplicate mapping protection, and `schema_migrations` support. No sync worker is required by scope. |

### Spec Compliance Matrix

| Spec | Scenario | Status | Runtime Evidence |
|------|----------|--------|------------------|
| local-relational-schema | Fresh local schema creation | PASS | `verify:schema`: 17/17 expected tables exist; base table names preserved. |
| local-relational-schema | Relational integrity is enabled | PASS | `verify:schema`: valid FK insert succeeds; invalid FK insert rejected with `PRAGMA foreign_keys = ON`. |
| local-relational-schema | Relationship lookup support | PASS | `verify:schema`: all 11 expected indexes exist. |
| local-relational-schema | Duplicate mapping protection | PASS | `verify:schema`: duplicate `(tabla, local_id)` mapping rejected. |
| local-relational-schema | Store answer attempt | PASS WITH WARNING | Schema and implementation support `question_answers`; full app service integration flow was not run because no app test harness exists. |
| local-relational-schema | Question with no AI answer | PASS | Schema permits questions without required `question_answers` rows. |
| local-relational-schema | FAQ filtered/general content | PASS | `faq_subjects` and `faq_topics` tables/FKs exist; general FAQ remains valid without relation rows. |
| azure-sql-persistence | Online AI response is persisted | WARNING / BLOCKED BY DEPLOYMENT | `saveToAzureSql()` exists and is exercised to safe connection attempt with fake config; real Azure SQL write requires deployed resource/connection string. |
| azure-sql-persistence | Cloud persistence failure | PASS | `verify:azure-func`: missing config throws useful non-secret error and caller catches/logs non-blocking failure. |
| azure-sql-persistence | New interaction write target | PASS | `verify:azure-func`: `saveToAzureSql()` present; `../db/connection` imported. |
| azure-sql-persistence | Legacy Dataverse artifacts | PASS | `verify:azure-func`: Dataverse terms absent from active function; legacy script marked `LEGACY`. |
| azure-sql-persistence | Answer data is normalized in cloud storage | PASS WITH WARNING | `azure-func/schema/init.sql` defines `questions` and `question_answers` with FK; not applied to a real Azure SQL database yet. |
| azure-sql-persistence | FAQ relations are represented | PASS WITH WARNING | `init.sql` defines `faq_subjects` and `faq_topics`; not applied to a real Azure SQL database yet. |
| azure-sql-persistence | Missing SQL configuration | PASS | `verify:azure-func`: absent `AZURE_SQL_CONNECTION_STRING` fails safely without leaking secrets. |
| azure-sql-persistence | Secret handling | PASS | `verify:azure-func`: `.env.example`, `local.settings.example.json`, and `connection.js` contain no hardcoded SQL secrets. |
| sync-foundation | Queue pending local change | PASS | `verify:schema`: `sync_queue` columns and operation constraint verified. |
| sync-foundation | Unsupported operation rejected | PASS | `verify:schema`: invalid `operacion` rejected by CHECK constraint. |
| sync-foundation | Store/prevent duplicate mappings | PASS | `verify:schema`: `sync_mappings` stores first mapping and rejects duplicate local mapping. |
| sync-foundation | App works before sync worker exists | PASS | Scope only requires schema foundation; no sync worker is required and no direct app-to-SQL path exists. |
| sync-foundation | Migration recorded/history inspected | PASS | `verify:schema`: migration version `1` is inserted and read back. |

### Design Coherence

Design was judged after specs.

| Design decision | Status | Evidence |
|-----------------|--------|----------|
| Preserve base schema and add approved tables | PASS | Schema smoke confirms required 17-table set. |
| Versioned local migration runner | PASS | Migration table and version recording verified. |
| Azure Function is the only cloud boundary | PASS | Expo client has no SQL secrets; Function owns SQL connection module. |
| Replace Dataverse with Azure SQL writer | PASS | Active function imports Azure SQL connection and contains no Dataverse terms. |
| Persistence failure must not break response | PASS | Safe-failure smoke confirms caught/logged non-blocking SQL errors and response paths. |
| Fire-and-forget persistence | WARNING | `saveToAzureSql()` is awaited before response. It remains safe-fail, but may add SQL latency and is not strictly fire-and-forget. |

### Task Completeness

Tasks were judged after specs and design.

| Area | Status |
|------|--------|
| Tasks total | 22 |
| Tasks marked complete in `tasks.md` | 22 |
| Tasks incomplete | 0 |
| Verification subtasks | PASS — now backed by reproducible `verify:schema` and `verify:azure-func` commands. |

### Issues Found

#### CRITICAL

- None.

#### WARNING

- **BLOCKED BY DEPLOYMENT**: real Azure SQL write was not executed because no Azure SQL resource or `AZURE_SQL_CONNECTION_STRING` was provided. This is not classified as a code failure because safe-failure behavior and DDL are verified.
- `saveToAzureSql()` is awaited before response; this preserves safety but deviates from the stricter fire-and-forget design wording and may add response latency.
- Full app service-layer integration (`questionService.createQuestionWithRelations()` and `feedbackService.saveFeedback()`) was not executed through an app test harness because the project has no configured test runner.

#### SUGGESTION

- After Azure SQL provisioning, run a deployed Function E2E smoke test that confirms rows are inserted into `questions` and `question_answers`.
- Add an integration test harness for local service writes when the project introduces a test runner.

### Remaining Blockers

- Azure SQL deployment details are still required for cloud E2E verification: server/database, authentication mode, and `AZURE_SQL_CONNECTION_STRING` app setting.

### Next Recommended

Archive the OpenSpec change as **PASS WITH WARNINGS**, then schedule deployment verification once Azure SQL infrastructure exists.

### Artifacts

- `openspec/changes/migrate-to-azure-sql-schema/verify-report.md`
- `scripts/verify-schema.mjs`
- `scripts/verify-azure-func-safe-failure.mjs`
- `package.json` (`verify:schema`, `verify:azure-func`)
