# Proposal: Migrate to Azure SQL Schema

## Intent

Move PolIAyuda from Dataverse write-only persistence to a relational Azure SQL path while completing the app's local SQLite schema for the approved ER model and preserving offline-first behavior.

## Scope

### In Scope
- Define the complete Expo SQLite schema in `schema.ts`, exported through `createTables()` and compatible with `expo-sqlite`.
- Preserve required base table names: `students`, `teachers`, `subjects`, `topics`, `questions`, `question_students`, `question_subjects`, `question_topics`, `feedback`, `teacher_assignments`, `faq`.
- Add approved tables: `question_answers`, `faq_subjects`, `faq_topics`, `sync_queue`, `sync_mappings`, `schema_migrations`.
- Enable `PRAGMA foreign_keys = ON` and migration-safe local schema evolution.
- Replace Azure Function Dataverse persistence with Azure SQL persistence.

### Out of Scope
- Provisioning Azure SQL or other Azure resources.
- Implementing full two-way sync processing.
- Renaming required base tables or removing Dataverse scripts beyond deprecating their path.

## Capabilities

### New Capabilities
- `local-relational-schema`: Complete local SQLite schema, indexes, constraints, and migrations for PolIAyuda.
- `azure-sql-persistence`: Backend persistence path that writes AI/question data to Azure SQL instead of Dataverse.
- `sync-foundation`: Local outbox and ID mapping tables for future offline-to-cloud sync.

### Modified Capabilities
- None; no existing OpenSpec specs are present.

## Approach

Use the approved full-schema direction from exploration. Keep base tables stable, add only approved supporting tables, and treat `teacher_assignments.turno` as already present. Implement additive SQLite DDL first, then update services/seeds as needed. Backend work should replace `saveToDataverse()` with an Azure SQL writer, but this proposal does not create cloud resources.

## Affected Areas

| Area | Impact | Description |
|------|--------|-------------|
| `src/database/schema.ts` | Modified | Complete `createTables()` schema, FKs, indexes, migrations. |
| `src/database/db.ts` | Modified | Foreign-key activation and migration bootstrap. |
| `src/database/seed.ts`, `src/data/models.ts`, `src/services/*` | Modified | Align seed data, types, and writes with new tables. |
| `azure-func/ask/index.js` | Modified | Replace Dataverse write with Azure SQL persistence. |
| `scripts/` | Modified/New | Add Azure SQL schema script; keep Dataverse scripts legacy. |

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Existing `respuesta_ia` data needs normalization | Med | Migrate into `question_answers` without dropping the old column initially. |
| No automated tests | Med | Use `npm run lint` plus manual schema/init verification. |
| Azure SQL auth/config differs from Dataverse | Med | Isolate DB connection config; do not provision in this phase. |

## Rollback Plan

Revert schema/service/backend changes, keep existing SQLite tables and Dataverse writer path, and leave added migration steps unapplied on clean installs.

## Dependencies

- Expo SDK 54 `expo-sqlite` behavior.
- Existing Azure Function runtime and future Azure SQL connection details.
- Azure CLI availability for later operational work, not provisioning during proposal.

## Success Criteria

- [ ] `schema.ts` exports `createTables()` with all required and approved tables.
- [ ] SQLite enables foreign keys and uses Expo-compatible SQL.
- [ ] Base table names remain unchanged.
- [ ] Azure Function persistence plan targets Azure SQL, not Dataverse.
- [ ] No Azure resources are created by this proposal.
