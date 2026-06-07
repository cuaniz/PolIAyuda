export type AiAnswer = {
  tipo_respuesta: 'online';
  fuente: string;
  tema: string;
  pregunta: string;
  respuesta_ia: string;
  created_at: string;
  persisted?: boolean;
  remote_question_id?: string | number;
  remote_answer_id?: string | number;
};

export type AskAiContext = {
  localQuestionId?: string;
  studentId?: string;
  subjectId?: string;
  topicId?: string;
};

type AskAiArgs = {
  pregunta: string;
  tema: string;
  context?: AskAiContext;
};

function isAiAnswer(value: unknown): value is AiAnswer {
  if (!value || typeof value !== 'object') return false;

  const answer = value as Partial<Record<keyof AiAnswer, unknown>>;

  return (
    answer.tipo_respuesta === 'online' &&
    typeof answer.fuente === 'string' &&
    typeof answer.tema === 'string' &&
    typeof answer.pregunta === 'string' &&
    typeof answer.respuesta_ia === 'string' &&
    answer.respuesta_ia.trim().length > 0 &&
    typeof answer.created_at === 'string'
  );
}

export async function askOnlineAi(args: AskAiArgs): Promise<AiAnswer | null> {
  const askUrl = process.env.EXPO_PUBLIC_POLIAYUDA_ASK_URL?.trim();
  if (!askUrl) return null;

  try {
    const body: Record<string, unknown> = {
      pregunta: args.pregunta,
      tema: args.tema,
    };
    if (args.context) {
      body.context = args.context;
    }

    const response = await fetch(askUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) return null;

    const data: unknown = await response.json();
    if (!isAiAnswer(data)) return null;

    return data;
  } catch {
    return null;
  }
}
