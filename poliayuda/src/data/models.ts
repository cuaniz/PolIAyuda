export type Student = {
  id: string;
  boleta: string;
  nombre: string;
  semestre: number;
  grupo: string;
  turno: string;
  created_at: string;
};

export type Subject = {
  id: string;
  nombre: string;
  semestre: number;
};

export type Topic = {
  id: string;
  subject_id: string;
  nombre: string;
  contenido_local: string;
  ejemplo_local: string;
  errores_comunes: string;
  guia_emergencia: string;
};

export type Question = {
  id: string;
  pregunta: string;
  respuesta_local: string;
  respuesta_ia: string;
  created_at: string;
  synced_at: string | null;
  answer_count: number;
};

export type QuestionStudent = {
  id: string;
  question_id: string;
  student_id: string;
  status: string;
  tipo_respuesta: 'offline' | 'online' | null;
};

export type QuestionSubject = {
  id: string;
  question_id: string;
  subject_id: string;
};

export type QuestionTopic = {
  id: string;
  question_id: string;
  topic_id: string;
};

export type Feedback = {
  id: string;
  question_id: string;
  student_id: string;
  estado_comprension: 'entendio' | 'parcial' | 'no_entendio';
  comentario: string;
  created_at: string;
};

export type Teacher = {
  id: string;
  numero_empleado: string;
  nombre: string;
  created_at: string;
};

export type TeacherAssignment = {
  id: string;
  teacher_id: string;
  subject_id: string;
  semestre: number;
  grupo: string;
  turno: string;
};

export type Faq = {
  id: string;
  audiencia: string;
  categoria: string;
  pregunta: string;
  respuesta: string;
};

export type QuestionAnswer = {
  id: string;
  question_id: string;
  respuesta: string;
  fuente: string;
  modelo: string | null;
  latencia_ms: number | null;
  created_at: string;
  synced_at: string | null;
};

export type FaqSubject = {
  id: string;
  faq_id: string;
  subject_id: string;
};

export type FaqTopic = {
  id: string;
  faq_id: string;
  topic_id: string;
};

export type SyncQueue = {
  id: string;
  tabla: string;
  registro_id: string;
  operacion: 'insert' | 'update' | 'delete';
  datos: string;
  intentos: number;
  created_at: string;
  proximo_intento: string;
};

export type SyncMapping = {
  id: string;
  tabla: string;
  local_id: string;
  remoto_id: string;
  created_at: string;
};

export type SchemaMigration = {
  version: number;
  descripcion: string;
  applied_at: string;
};
