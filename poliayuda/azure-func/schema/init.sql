-- ============================================================================
-- PolIAyuda — Azure SQL relational schema
--
-- Mirrors the local SQLite entity model with SQL Server types.
-- Excludes sync_queue and schema_migrations (local-only concerns).
--
-- Run against target Azure SQL database:
--   sqlcmd -S <server>.database.windows.net -d <database> -U <user> -P <pass> -i init.sql
--   Or via scripts/create-azure-sql-schema.ps1
-- ============================================================================

-- Students
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'students')
CREATE TABLE students (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  boleta        NVARCHAR(50)     NOT NULL UNIQUE,
  nombre        NVARCHAR(255)    NOT NULL,
  semestre      INT              NOT NULL,
  grupo         NVARCHAR(50)     NOT NULL,
  turno         NVARCHAR(50)     NOT NULL,
  created_at    DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  updated_at    DATETIME2        NULL,
  deleted_at    DATETIME2        NULL
);

-- Teachers
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'teachers')
CREATE TABLE teachers (
  id               INT IDENTITY(1,1) PRIMARY KEY,
  local_id         NVARCHAR(255)    NOT NULL,
  numero_empleado  NVARCHAR(50)     NOT NULL UNIQUE,
  nombre           NVARCHAR(255)    NOT NULL,
  created_at       DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  updated_at       DATETIME2        NULL,
  deleted_at       DATETIME2        NULL
);

-- Subjects
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'subjects')
CREATE TABLE subjects (
  id         INT IDENTITY(1,1) PRIMARY KEY,
  local_id   NVARCHAR(255)    NOT NULL,
  nombre     NVARCHAR(255)    NOT NULL,
  semestre   INT              NOT NULL,
  created_at DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  updated_at DATETIME2        NULL
);

-- Topics
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'topics')
CREATE TABLE topics (
  id               INT IDENTITY(1,1) PRIMARY KEY,
  local_id         NVARCHAR(255)   NOT NULL,
  subject_id       INT             NOT NULL,
  nombre           NVARCHAR(255)   NOT NULL,
  contenido_local  NVARCHAR(MAX)   NOT NULL,
  ejemplo_local    NVARCHAR(MAX)   NOT NULL,
  errores_comunes  NVARCHAR(MAX)   NOT NULL,
  guia_emergencia  NVARCHAR(MAX)   NOT NULL,
  created_at       DATETIME2       NOT NULL DEFAULT GETUTCDATE(),
  updated_at       DATETIME2       NULL,
  CONSTRAINT FK_topics_subjects FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

-- Questions
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'questions')
CREATE TABLE questions (
  id              INT IDENTITY(1,1) PRIMARY KEY,
  local_id        NVARCHAR(255)    NOT NULL,
  pregunta        NVARCHAR(MAX)    NOT NULL,
  respuesta_local NVARCHAR(MAX)    NOT NULL,
  created_at      DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  updated_at      DATETIME2        NULL,
  deleted_at      DATETIME2        NULL
);

-- Question answers (AI response metadata, separated from question text)
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'question_answers')
CREATE TABLE question_answers (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  question_id   INT              NOT NULL,
  respuesta     NVARCHAR(MAX)    NOT NULL,
  fuente        NVARCHAR(100)    NOT NULL DEFAULT 'local',
  modelo        NVARCHAR(100)    NULL,
  latencia_ms   INT              NULL,
  created_at    DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  CONSTRAINT FK_question_answers_questions FOREIGN KEY (question_id) REFERENCES questions(id)
);

-- Question ↔ Student junction
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'question_students')
CREATE TABLE question_students (
  id              INT IDENTITY(1,1) PRIMARY KEY,
  local_id        NVARCHAR(255)    NOT NULL,
  question_id     INT              NOT NULL,
  student_id      INT              NOT NULL,
  status          NVARCHAR(50)     NOT NULL,
  tipo_respuesta  NVARCHAR(20)     NULL,
  CONSTRAINT FK_question_students_questions FOREIGN KEY (question_id) REFERENCES questions(id),
  CONSTRAINT FK_question_students_students FOREIGN KEY (student_id) REFERENCES students(id)
);

-- Question ↔ Subject junction
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'question_subjects')
CREATE TABLE question_subjects (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  question_id   INT              NOT NULL,
  subject_id    INT              NOT NULL,
  CONSTRAINT FK_question_subjects_questions FOREIGN KEY (question_id) REFERENCES questions(id),
  CONSTRAINT FK_question_subjects_subjects FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

-- Question ↔ Topic junction
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'question_topics')
CREATE TABLE question_topics (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  question_id   INT              NOT NULL,
  topic_id      INT              NOT NULL,
  CONSTRAINT FK_question_topics_questions FOREIGN KEY (question_id) REFERENCES questions(id),
  CONSTRAINT FK_question_topics_topics   FOREIGN KEY (topic_id)    REFERENCES topics(id)
);

-- Feedback
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'feedback')
CREATE TABLE feedback (
  id                   INT IDENTITY(1,1) PRIMARY KEY,
  local_id             NVARCHAR(255)    NOT NULL,
  question_id          INT              NOT NULL,
  student_id           INT              NOT NULL,
  estado_comprension   NVARCHAR(50)     NOT NULL,
  comentario           NVARCHAR(MAX)    NOT NULL,
  created_at           DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  updated_at           DATETIME2        NULL,
  deleted_at           DATETIME2        NULL,
  CONSTRAINT FK_feedback_questions FOREIGN KEY (question_id) REFERENCES questions(id),
  CONSTRAINT FK_feedback_students  FOREIGN KEY (student_id)  REFERENCES students(id)
);

-- Teacher assignments
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'teacher_assignments')
CREATE TABLE teacher_assignments (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  teacher_id    INT              NOT NULL,
  subject_id    INT              NOT NULL,
  semestre      INT              NOT NULL,
  grupo         NVARCHAR(50)     NOT NULL,
  turno         NVARCHAR(50)     NOT NULL,
  created_at    DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  updated_at    DATETIME2        NULL,
  CONSTRAINT FK_teacher_assignments_teachers FOREIGN KEY (teacher_id) REFERENCES teachers(id),
  CONSTRAINT FK_teacher_assignments_subjects FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

-- FAQ
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'faq')
CREATE TABLE faq (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  audiencia     NVARCHAR(100)    NOT NULL,
  categoria     NVARCHAR(100)    NOT NULL,
  pregunta      NVARCHAR(MAX)    NOT NULL,
  respuesta     NVARCHAR(MAX)    NOT NULL,
  created_at    DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  updated_at    DATETIME2        NULL,
  deleted_at    DATETIME2        NULL
);

-- FAQ ↔ Subject junction
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'faq_subjects')
CREATE TABLE faq_subjects (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  faq_id        INT              NOT NULL,
  subject_id    INT              NOT NULL,
  CONSTRAINT FK_faq_subjects_faq     FOREIGN KEY (faq_id)     REFERENCES faq(id),
  CONSTRAINT FK_faq_subjects_subjects FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

-- FAQ ↔ Topic junction
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'faq_topics')
CREATE TABLE faq_topics (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  local_id      NVARCHAR(255)    NOT NULL,
  faq_id        INT              NOT NULL,
  topic_id      INT              NOT NULL,
  CONSTRAINT FK_faq_topics_faq   FOREIGN KEY (faq_id)  REFERENCES faq(id),
  CONSTRAINT FK_faq_topics_topics FOREIGN KEY (topic_id) REFERENCES topics(id)
);

-- Sync mappings (remote-only staging for future two-way sync)
IF NOT EXISTS (SELECT 1 FROM sys.tables WHERE name = 'sync_mappings')
CREATE TABLE sync_mappings (
  id            INT IDENTITY(1,1) PRIMARY KEY,
  tabla         NVARCHAR(100)    NOT NULL,
  local_id      NVARCHAR(255)    NOT NULL,
  remoto_id     INT              NOT NULL,
  created_at    DATETIME2        NOT NULL DEFAULT GETUTCDATE(),
  CONSTRAINT UQ_sync_mappings_local UNIQUE (tabla, local_id)
);

-- ============================================================================
-- Indexes for query performance
-- ============================================================================

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_question_answers_question')
  CREATE INDEX IX_question_answers_question ON question_answers(question_id);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_faq_subjects_faq')
  CREATE INDEX IX_faq_subjects_faq ON faq_subjects(faq_id, subject_id);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_faq_topics_faq')
  CREATE INDEX IX_faq_topics_faq ON faq_topics(faq_id, topic_id);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_sync_mappings_local')
  CREATE INDEX IX_sync_mappings_local ON sync_mappings(tabla, local_id);
