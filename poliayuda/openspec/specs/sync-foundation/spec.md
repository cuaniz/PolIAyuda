# Sync Foundation Specification

## Purpose

Define the local offline-first foundation for future sync without requiring full two-way sync in this change.

## Requirements

### Requirement: Local Sync Queue

The local database MUST provide a `sync_queue` outbox that can record pending insert, update, and delete operations for local records while the app remains offline-first.

#### Scenario: Queue pending local change

- GIVEN a syncable local record changes
- WHEN the change needs future cloud synchronization
- THEN a `sync_queue` entry can represent the table, record id, operation, payload, attempt count, creation time, and next attempt time

#### Scenario: Unsupported operation rejected

- GIVEN a queue entry uses an operation other than insert, update, or delete
- WHEN the entry is stored
- THEN the schema MUST reject the invalid operation

### Requirement: Local-To-Remote ID Mapping

The local database MUST provide `sync_mappings` to map local record identifiers to remote Azure SQL identifiers by table.

#### Scenario: Store remote mapping

- GIVEN a local record has been associated with a remote record
- WHEN the mapping is stored
- THEN the table name, local id, remote id, and creation time are available

#### Scenario: Prevent duplicate local mappings

- GIVEN a mapping already exists for a table and local id
- WHEN a second mapping is stored for the same table and local id
- THEN the schema MUST reject the duplicate

### Requirement: Sync Scope Boundary

This change SHALL provide sync schema support only. It MUST NOT require full two-way sync processing, conflict resolution, or direct app-to-SQL connectivity.

#### Scenario: App works before sync worker exists

- GIVEN the sync queue and mappings exist
- WHEN no sync worker has processed queued records
- THEN local app behavior remains valid
- AND records can remain pending for future processing

#### Scenario: No direct cloud database access

- GIVEN the app has pending sync records
- WHEN the app is offline or online
- THEN it MUST NOT connect directly to Azure SQL

### Requirement: Migration Tracking

The local database MUST provide `schema_migrations` so applied schema versions can be represented without requiring a database wipe.

#### Scenario: Migration recorded

- GIVEN a schema migration is applied
- WHEN the migration completes
- THEN its version, description, and applied time can be recorded

#### Scenario: Migration history inspected

- GIVEN the app database has existing data
- WHEN schema state is inspected
- THEN applied migrations are distinguishable from pending migrations

### Requirement: Sync Foundation Verification Evidence

Because no automated test runner exists, verification MUST include lint evidence and manual database inspection showing queue, mapping, and migration tables plus their key constraints.

#### Scenario: Verification without automated tests

- GIVEN the sync foundation is implemented
- WHEN verification is performed
- THEN `npm run lint` is run
- AND manual evidence confirms queue operations, mapping uniqueness, and migration records
