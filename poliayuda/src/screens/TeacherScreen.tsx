import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopAppBar } from '@/src/components/TopAppBar';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

export default function TeacherScreen() {
  const router = useRouter();
  const {
    getCurrentTeacher,
    getTeacherDashboardSummary,
    getTeacherCriticalTopics,
    getTeacherAssignmentsForCurrentTeacher,
    isOnline,
    logout,
  } = useAppState();

  const teacher = getCurrentTeacher();
  const [summary, setSummary] = useState({ dudasRecibidas: 0, temasCriticos: 0, comprensionBaja: 0, usoSinInternet: 0 });
  const [groups, setGroups] = useState<{ id: string; materia: string; semestre: number; grupo: string; turno: string }[]>([]);
  const [criticalTopics, setCriticalTopics] = useState<
    { topicId: string; topicNombre: string; materia: string; dudas: number; estado: 'Bajo control' | 'Requiere repaso' | 'Prioridad alta'; recomendacion: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!teacher) router.replace('/login');
  }, [router, teacher]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [s, g, c] = await Promise.all([
          getTeacherDashboardSummary(),
          getTeacherAssignmentsForCurrentTeacher(),
          getTeacherCriticalTopics(),
        ]);
        if (active) {
          setSummary(s);
          setGroups(g);
          setCriticalTopics(c);
        }
      } catch {
        if (active) setError('No se pudieron cargar los datos del panel docente.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [
    getTeacherAssignmentsForCurrentTeacher,
    getTeacherCriticalTopics,
    getTeacherDashboardSummary,
  ]);

  const totalDudas = summary.dudasRecibidas;
  const pctOffline = totalDudas > 0 ? Math.round((summary.usoSinInternet / totalDudas) * 100) : 0;
  const pctNoEntendio = totalDudas > 0 ? Math.round((summary.comprensionBaja / totalDudas) * 100) : 0;

  let insight = 'Aún no hay suficiente actividad para generar recomendaciones.';
  if (totalDudas > 0) {
    if (summary.temasCriticos > 3) {
      insight = `Hay ${summary.temasCriticos} temas que requieren atención urgente. ${pctNoEntendio}% de las respuestas indican que los alumnos siguen con duda. Revisa los temas marcados en rojo.`;
    } else if (summary.temasCriticos > 0) {
      insight = `${summary.temasCriticos} temas necesitan repaso. El ${pctOffline}% de las consultas fueron sin internet, lo que sugiere que varios alumnos estudian fuera del horario escolar.`;
    } else {
      insight = `¡Buen trabajo! Todos los temas están bajo control. ${pctOffline > 50 ? `Eso sí, el ${pctOffline}% de las consultas son offline; considera compartir materiales descargables.` : 'Los alumnos están usando mayormente el modo en línea.'}`;
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page}>
        <TopAppBar title="Panel Docente" isOnline={isOnline} />
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={() => {
            logout();
            router.replace('/login');
          }}>
          <Text style={styles.logoutText}>Cerrar sesión</Text>
        </TouchableOpacity>

        <Text style={styles.teacherName}>{teacher?.nombre ?? 'Docente'}</Text>
        {loading ? <Text style={styles.helperText}>Cargando panel docente...</Text> : null}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {!loading && totalDudas > 0 && (
          <View style={styles.insightCard}>
            <Text style={styles.insightText}>{insight}</Text>
          </View>
        )}

        <View style={styles.summaryGrid}>
          <SummaryCard
            label="Preguntas de alumnos"
            value={`${totalDudas} en total`}
            tone="neutral"
          />
          <SummaryCard
            label="Sin entender"
            value={`${summary.comprensionBaja} (${pctNoEntendio}%)`}
            tone={pctNoEntendio > 40 ? 'danger' : pctNoEntendio > 20 ? 'warning' : 'success'}
          />
          <SummaryCard
            label="Temas con dudas"
            value={`${summary.temasCriticos} temas`}
            tone={summary.temasCriticos > 3 ? 'danger' : summary.temasCriticos > 0 ? 'warning' : 'success'}
          />
          <SummaryCard
            label="Consultas offline"
            value={`${summary.usoSinInternet} (${pctOffline}%)`}
            tone={pctOffline > 60 ? 'warning' : 'neutral'}
          />
        </View>

        <Text style={styles.sectionTitle}>Mis asignaciones</Text>
        {!loading && groups.length === 0 ? <Text style={styles.helperText}>No hay grupos asignados.</Text> : null}
        {groups.map((group) => (
          <View key={group.id} style={styles.card}>
            <Text style={styles.cardTitle}>{group.materia}</Text>
            <Text style={styles.cardText}>Grupo: {group.grupo}</Text>
            <Text style={styles.cardText}>Semestre: {group.semestre}</Text>
            <Text style={styles.cardText}>Turno: {group.turno}</Text>
            <TouchableOpacity style={styles.actionButton} onPress={() => router.push(`/teacher-progress?assignmentId=${group.id}`)}>
              <Text style={styles.actionText}>Ver métricas del grupo</Text>
            </TouchableOpacity>
          </View>
        ))}

        <Text style={styles.sectionTitle}>Preguntas por tema</Text>
        {!loading && criticalTopics.length === 0 ? <Text style={styles.helperText}>Todavía no hay datos de dudas por tema.</Text> : null}
        {criticalTopics.map((topic) => (
          <View key={topic.topicId} style={styles.card}>
            <Text style={styles.cardTitle}>{topic.topicNombre}</Text>
            <Text style={styles.cardText}>Materia: {topic.materia}</Text>
            <Text style={styles.cardText}>Preguntas registradas: {topic.dudas}</Text>
            <View style={[styles.badge, topic.estado === 'Prioridad alta' ? styles.badgeDanger : topic.estado === 'Requiere repaso' ? styles.badgeWarning : styles.badgeSuccess]}>
              <Text style={styles.badgeText}>{topic.estado}</Text>
            </View>
            <Text style={styles.recommendation}>{topic.recomendacion}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryCard({ label, value, tone }: { label: string; value: string; tone: 'neutral' | 'success' | 'warning' | 'danger' }) {
  return (
    <View style={[styles.summaryCard, tone === 'success' ? styles.summarySuccess : tone === 'warning' ? styles.summaryWarning : tone === 'danger' ? styles.summaryDanger : styles.summaryNeutral]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  page: { padding: 16, paddingBottom: 24 },
  logoutButton: {
    alignSelf: 'flex-end',
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  logoutText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  teacherName: { color: colors.onSurface, fontSize: 20, fontWeight: '800', marginBottom: 10 },
  helperText: { color: colors.onSurfaceVariant, fontSize: 12, marginBottom: 8 },
  errorText: { color: colors.primary, fontSize: 12, marginBottom: 8 },
  insightCard: {
    backgroundColor: colors.primaryContainer,
    borderRadius: 14,
    marginBottom: 14,
    padding: 14,
  },
  insightText: {
    color: colors.onPrimary,
    fontSize: 14,
    lineHeight: 20,
  },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  summaryCard: { borderRadius: 12, minWidth: '48%', padding: 12 },
  summaryNeutral: { backgroundColor: '#eaf2fb' },
  summarySuccess: { backgroundColor: '#e8f6ea' },
  summaryWarning: { backgroundColor: '#fff3d6' },
  summaryDanger: { backgroundColor: '#f8e2e7' },
  summaryLabel: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600' },
  summaryValue: { color: colors.onSurface, fontSize: 18, fontWeight: '800', marginTop: 3 },
  sectionTitle: { color: colors.primary, fontSize: 17, fontWeight: '800', marginBottom: 8, marginTop: 6 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    padding: 12,
  },
  cardTitle: { color: colors.onSurface, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  cardText: { color: colors.onSurfaceVariant, fontSize: 13 },
  actionButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: 10,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  actionText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
  badge: { alignSelf: 'flex-start', borderRadius: 999, marginTop: 8, paddingHorizontal: 10, paddingVertical: 5 },
  badgeSuccess: { backgroundColor: '#d7f0dc' },
  badgeWarning: { backgroundColor: '#ffeec2' },
  badgeDanger: { backgroundColor: '#f3ccd8' },
  badgeText: { color: colors.onSurface, fontSize: 12, fontWeight: '700' },
  recommendation: { color: colors.onSurfaceVariant, fontSize: 12, marginTop: 8 },
});
