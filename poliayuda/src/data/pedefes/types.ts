export type PedefesTopic = {
  nombre: string;
  contenido_local: string;
  ejemplo_local: string;
  errores_comunes: string;
  guia_emergencia: string;
};

export type PedefesQuestion = {
  pregunta: string;
  respuesta_local: string;
  respuesta_ia: string;
};

export type PedefesRelation = {
  question_index: number;
  topic_index: number;
};

export type PedefesJson = {
  topics: PedefesTopic[];
  questions: PedefesQuestion[];
  relations: PedefesRelation[];
};
