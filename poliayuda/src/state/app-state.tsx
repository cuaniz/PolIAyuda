import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { createTables } from '@/src/database/schema';
import { seedDatabase } from '@/src/database/seed';
import { runMigrations } from '@/src/database/db';
import { Student, Subject, Teacher, Topic } from '@/src/data/models';
import { saveFeedback as saveFeedbackService } from '@/src/services/feedbackService';
import { syncCatalogForStudent } from '@/src/services/bootstrapService';
import { getIsOnline, subscribeNetwork } from '@/src/services/network';
import { processSyncQueue } from '@/src/services/syncService';
import {
  createQuestionWithRelations,
  getQuestionById,
  getRenderedAnswer,
  getStudentHistory,
} from '@/src/services/questionService';
import {
  getTeacherAssignmentProgress,
  getTeacherAssignmentsForView,
  getTeacherCriticalTopics,
  getTeacherDashboardSummary,
  getTeacherStudentsNeedingFollowUp,
  loginByNumeroEmpleado,
} from '@/src/services/teacherService';
import { loginByBoleta } from '@/src/services/studentService';
import { getSubjectsBySemestre } from '@/src/services/subjectService';
import { getTopicsBySubjectId, searchTopics as searchTopicsService } from '@/src/services/topicService';

type Session = {
  userType: 'estudiante' | 'profesor' | null;
  student: Student | null;
  teacher: Teacher | null;
};

const SESSION_STORAGE_KEY = 'poliayuda.session';

type StoredSession =
  | { userType: 'estudiante'; boleta: string }
  | { userType: 'profesor'; numeroEmpleado: string };

async function readStoredSession(): Promise<StoredSession | null> {
  try {
    const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

async function writeStoredSession(value: StoredSession) {
  try {
    await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // ignore persistence errors to avoid blocking app startup
  }
}

async function clearStoredSession() {
  try {
    await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore persistence errors to avoid blocking app startup
  }
}

type AppStateValue = {
  initialized: boolean;
  isOnline: boolean;
  session: Session;
  loginStudent: (boleta: string) => Promise<Student | null>;
  loginTeacher: (numeroEmpleado: string) => Promise<Teacher | null>;
  logout: () => void;
  getCurrentStudent: () => Student | null;
  getCurrentTeacher: () => Teacher | null;
  getSubjectsForCurrentStudent: () => Promise<Subject[]>;
  getTopicsBySubject: (subjectId: string) => Promise<Topic[]>;
  searchTopics: (query: string) => Promise<{ id: string; nombre: string; subjectNombre: string; subjectId: string }[]>;
  createQuestionWithRelations: (args: {
    pregunta: string;
    student_id: string;
    subject_id: string;
    topic_id: string;
  }) => Promise<{ questionId: string; mode: 'offline' | 'online' }>;
  getRenderedAnswer: (questionId: string) => Promise<{ mode: 'offline' | 'online'; text: string } | null>;
  getQuestionById: (id: string) => Promise<{ id: string; pregunta: string } | null>;
  saveFeedback: (args: {
    question_id: string;
    student_id: string;
    estado_comprension: 'entendio' | 'parcial' | 'no_entendio';
    comentario: string;
  }) => Promise<void>;
  getHistoryForCurrentStudent: () => Promise<
    {
      question_id: string;
      pregunta: string;
      created_at: string;
      subject_nombre: string;
      topic_nombre: string;
      tipo_respuesta: string;
      status: string;
      estado_comprension: string | null;
      comentario: string | null;
    }[]
  >;
  getTeacherAssignmentsForCurrentTeacher: () => Promise<
    { id: string; materia: string; semestre: number; grupo: string; turno: string }[]
  >;
  getTeacherDashboardSummary: () => Promise<{
    dudasRecibidas: number;
    usoSinInternet: number;
    comprensionBaja: number;
    temasCriticos: number;
  }>;
  getTeacherCriticalTopics: () => Promise<
    {
      topicId: string;
      topicNombre: string;
      materia: string;
      dudas: number;
      estado: 'Bajo control' | 'Requiere repaso' | 'Prioridad alta';
      recomendacion: string;
    }[]
  >;
  getTeacherStudentsNeedingFollowUp: () => Promise<
    { studentId: string; nombre: string; grupo: string; materiaId: string; materia: string; ultimoEstado: string; totalDudas: number }[]
  >;
  getTeacherAssignmentProgress: (assignmentId: string) => Promise<{
    summary: {
      materia: string;
      semestre: number;
      grupo: string;
      turno: string;
      dudas: number;
      noEntendio: number;
      parcial: number;
      entendio: number;
      offline: number;
      online: number;
    };
    students: { studentId: string; nombre: string; grupo: string; ultimoEstado: string; totalDudas: number }[];
    topics: { topicId: string; topicNombre: string; totalDudas: number }[];
  }>;
};

const AppStateContext = createContext<AppStateValue | null>(null);

let localDatabaseSetupPromise: Promise<void> | null = null;

function ensureLocalDatabaseSetup() {
  if (!localDatabaseSetupPromise) {
    localDatabaseSetupPromise = (async () => {
      await createTables();
      await runMigrations();
      await seedDatabase({ force: false });
    })().catch((error) => {
      localDatabaseSetupPromise = null;
      throw error;
    });
  }

  return localDatabaseSetupPromise;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(false);
  const [isOnline, setIsOnline] = useState(false);
  const [session, setSession] = useState<Session>({ userType: null, student: null, teacher: null });
  const onlineSyncInFlight = useRef<Promise<void> | null>(null);

  const runOnlineSync = async (boleta?: string) => {
    if (onlineSyncInFlight.current) return onlineSyncInFlight.current;

    onlineSyncInFlight.current = (async () => {
      if (boleta) {
        await syncCatalogForStudent(boleta);
      }
      await processSyncQueue();
    })().finally(() => {
      onlineSyncInFlight.current = null;
    });

    return onlineSyncInFlight.current;
  };

  useEffect(() => {
    let mounted = true;
    let unsubscribeNetwork: (() => void) | undefined;

    const persistSession = async (sessionToPersist: Session) => {
      if (sessionToPersist.userType === 'estudiante' && sessionToPersist.student) {
        await writeStoredSession({ userType: 'estudiante', boleta: sessionToPersist.student.boleta });
        return;
      }

      if (sessionToPersist.userType === 'profesor' && sessionToPersist.teacher) {
        await writeStoredSession({ userType: 'profesor', numeroEmpleado: sessionToPersist.teacher.numero_empleado });
        return;
      }

      await clearStoredSession();
    };

    const restoreSession = async () => {
      const saved = await readStoredSession();
      if (!saved) return;

      try {
        if (saved.userType === 'estudiante') {
          const student = await loginByBoleta(saved.boleta);
          if (student && mounted) {
            const restored: Session = { userType: 'estudiante', student, teacher: null };
            setSession(restored);
            await persistSession(restored);
            return;
          }
        }

        if (saved.userType === 'profesor') {
          const teacher = await loginByNumeroEmpleado(saved.numeroEmpleado);
          if (teacher && mounted) {
            const restored: Session = { userType: 'profesor', teacher, student: null };
            setSession(restored);
            await persistSession(restored);
            return;
          }
        }
      } catch {
        // no-op
      }

      await clearStoredSession();
    };

    const setup = async () => {
      await ensureLocalDatabaseSetup();
      await restoreSession();
      const online = await getIsOnline();
      if (online) {
        const saved = await readStoredSession();
        if (saved?.userType === 'estudiante') {
          await runOnlineSync(saved.boleta);
        } else {
          await runOnlineSync();
        }
      }
      if (mounted) {
        setIsOnline(online);
        setInitialized(true);
        unsubscribeNetwork = subscribeNetwork((nextOnline) => {
          if (!mounted) return;

          setIsOnline(nextOnline);
          if (nextOnline) {
            void readStoredSession().then((saved) => {
              if (saved?.userType === 'estudiante') {
                void runOnlineSync(saved.boleta);
                return;
              }
              void runOnlineSync();
            });
          }
        });
      }
    };

    void setup();

    return () => {
      mounted = false;
      unsubscribeNetwork?.();
    };
  }, []);

  useEffect(() => {
    if (!initialized || !isOnline || session.userType !== 'estudiante' || !session.student) return;

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void runOnlineSync(session.student?.boleta ?? '');
      }
    });

    return () => subscription.remove();
  }, [initialized, isOnline, session.student, session.userType]);

  const value = useMemo<AppStateValue>(() => {
    const loginStudent = async (boleta: string) => {
      const student = await loginByBoleta(boleta);
      if (student) {
        if (isOnline) {
          await runOnlineSync(student.boleta);
        }
        const nextSession: Session = { userType: 'estudiante', student, teacher: null };
        setSession(nextSession);
        await writeStoredSession({ userType: 'estudiante', boleta: student.boleta });
      }
      return student ?? null;
    };

    const loginTeacher = async (numeroEmpleado: string) => {
      const teacher = await loginByNumeroEmpleado(numeroEmpleado);
      if (teacher) {
        const nextSession: Session = { userType: 'profesor', teacher, student: null };
        setSession(nextSession);
        await writeStoredSession({ userType: 'profesor', numeroEmpleado: teacher.numero_empleado });
      }
      return teacher ?? null;
    };

    const logout = () => {
      setSession({ userType: null, student: null, teacher: null });
      void clearStoredSession();
    };

    return {
      initialized,
      isOnline,
      session,
      loginStudent,
      loginTeacher,
      logout,
      getCurrentStudent: () => session.student,
      getCurrentTeacher: () => session.teacher,
      getSubjectsForCurrentStudent: async () => {
        if (!session.student) return [];
        return getSubjectsBySemestre(session.student.semestre);
      },
      getTopicsBySubject: getTopicsBySubjectId,
      searchTopics: async (query: string) => {
        if (!session.student || !query.trim()) return [];
        return searchTopicsService(session.student.semestre, query.trim());
      },
      createQuestionWithRelations,
      getRenderedAnswer,
      getQuestionById: async (id: string) => {
        const question = await getQuestionById(id);
        return question ? { id: question.id, pregunta: question.pregunta } : null;
      },
      saveFeedback: saveFeedbackService,
      getHistoryForCurrentStudent: async () => {
        if (!session.student) return [];
        return getStudentHistory(session.student.id);
      },
      getTeacherAssignmentsForCurrentTeacher: async () => {
        if (!session.teacher) return [];
        return getTeacherAssignmentsForView(session.teacher.id);
      },
      getTeacherDashboardSummary: async () => {
        if (!session.teacher) return { dudasRecibidas: 0, usoSinInternet: 0, comprensionBaja: 0, temasCriticos: 0 };
        return getTeacherDashboardSummary(session.teacher.id);
      },
      getTeacherCriticalTopics: async () => {
        if (!session.teacher) return [];
        return getTeacherCriticalTopics(session.teacher.id);
      },
      getTeacherStudentsNeedingFollowUp: async () => {
        if (!session.teacher) return [];
        return getTeacherStudentsNeedingFollowUp(session.teacher.id);
      },
      getTeacherAssignmentProgress: async (assignmentId: string) => {
        if (!session.teacher) {
          return {
            summary: {
              materia: 'Materia',
              semestre: 0,
              grupo: '-',
              turno: '-',
              dudas: 0,
              noEntendio: 0,
              parcial: 0,
              entendio: 0,
              offline: 0,
              online: 0,
            },
            students: [],
            topics: [],
          };
        }
        return getTeacherAssignmentProgress(session.teacher.id, assignmentId);
      },
    };
  }, [initialized, isOnline, session]);

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const context = useContext(AppStateContext);
  if (!context) throw new Error('useAppState must be used inside AppStateProvider');
  return context;
}
