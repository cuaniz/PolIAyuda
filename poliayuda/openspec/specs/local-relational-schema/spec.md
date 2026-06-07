# Local Relational Schema Specification

## Purpose

Define the final local SQLite data contract for PolIAyuda while preserving the approved table names and offline-first local behavior.

## Requirements

### Requirement: Approved Local Table Set

The local database MUST expose the required base tables `students`, `teachers`, `subjects`, `topics`, `questions`, `question_students`, `question_subjects`, `question_topics`, `feedback`, `teacher_assignments`, and `faq`, plus the approved additions `question_answers`, `faq_subjects`, `faq_topics`, `sync_queue`, `sync_mappings`, and `schema_migrations`. Required base tables MUST NOT be renamed. Schema initialization MUST be compatible with Expo SQLite and available through the app's `createTables()` startup contract.

#### Scenario: Fresh local schema creation

- GIVEN a fresh app database
- WHEN local schema initialization completes through `createTables()`
- THEN every required and approved table exists
- AND required base table names are unchanged

#### Scenario: Relational integrity is enabled

- GIVEN records reference students, subjects, topics, questions, FAQ entries, or teachers
- WHEN a referenced parent record does not exist
- THEN the local database MUST reject the invalid relation
- AND foreign-key enforcement (`PRAGMA foreign_keys = ON`) is enabled for local operations

### Requirement: Local Index Contract

The local schema MUST include indexes for relationship lookups and sync scheduling, including existing lookup paths for subjects, topics, question-student, question-subject, question-topic, and feedback-question-student relations, plus new lookup paths for `question_answers(question_id)`, FAQ-subjects, FAQ-topics, sync-queue next attempt, and sync-mapping local ids.

#### Scenario: Relationship lookup support

- GIVEN a question, FAQ entry, or pending sync operation
- WHEN the app filters by related student, subject, topic, question, or next sync attempt
- THEN the corresponding indexed lookup path exists

#### Scenario: Duplicate mapping protection

- GIVEN a local record already mapped for a table
- WHEN another mapping is stored for the same table and local id
- THEN the schema MUST reject the duplicate mapping

### Requirement: AI Answers Are Separate From Questions

The system MUST persist AI answer records separately from question records, while preserving each answer's relation to exactly one question and its source metadata.

#### Scenario: Store answer attempt

- GIVEN a saved question receives an AI answer
- WHEN the answer is persisted locally
- THEN a `question_answers` record is created for that question
- AND the answer text, source, model, latency, created time, and sync time can be represented

#### Scenario: Question with no AI answer

- GIVEN a question only has local fallback content
- WHEN the question is saved
- THEN the question remains valid without a `question_answers` row

### Requirement: FAQ Subject And Topic Relations

The system MUST allow FAQ entries to be related to zero or more subjects and zero or more topics without changing the `faq` base table name.

#### Scenario: FAQ filtered by academic context

- GIVEN an FAQ is related to a subject or topic
- WHEN FAQ content is filtered by that academic context
- THEN the relation is available through `faq_subjects` or `faq_topics`

#### Scenario: General FAQ remains valid

- GIVEN an FAQ has no subject or topic relation
- WHEN FAQ content is loaded
- THEN the FAQ remains valid as general content

### Requirement: Local Schema Verification Evidence

Because the project has no test runner or typecheck script, implementation verification MUST include available lint evidence and manual schema-init evidence for table creation, foreign-key enforcement, required indexes, and migration tracking.

#### Scenario: Verification without automated tests

- GIVEN the schema change is implemented
- WHEN verification is performed
- THEN `npm run lint` is run
- AND manual evidence confirms schema initialization and required tables/indexes
