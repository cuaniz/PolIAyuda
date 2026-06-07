import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopAppBar } from '@/src/components/TopAppBar';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

type Summary = {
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

export default function TeacherProgressScreen() {
  const router = useRouter();
  const { assignmentId } = useLocalSearchParams<{ assignmentId?: string }>();
  const { getTeacherAssignmentProgress, isOnline } = useAppState();
  const [summary, setSummary] = useState<Summary>({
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
  });
  const [topics, setTopics] = useState<{ topicId: string; topicNombre: string; totalDudas: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!assignmentId) {
        setError('No se encontró el grupo seleccionado.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError('');
      try {
        const result = await getTeacherAssignmentProgress(assignmentId);
        if (active) {
          setSummary(result.summary);
          setTopics(result.topics);
        }
      } catch {
        if (active) setError('No se pudo cargar el avance del grupo.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [assignmentId, getTeacherAssignmentProgress]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page}>
        <TopAppBar title="Avance del grupo" isOnline={isOnline} showBack onBackPress={() => router.back()} />

        <Text style={styles.title}>{summary.materia}</Text>
        <Text style={styles.meta}>{`Semestre ${summary.semestre || '-'} - Grupo ${summary.grupo} - Turno ${summary.turno}`}</Text>

        {loading ? <Text style={styles.helper}>Cargando avance...</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <View style={styles.statsRow}>
          <StatCard label="Preguntas" value={summary.dudas} tone="neutral" />
          <StatCard label="Offline" value={summary.offline} tone="neutral" />
          <StatCard label="Online" value={summary.online} tone="success" />
          <StatCard label="Sigue con duda" value={summary.noEntendio} tone="danger" />
          <StatCard label="Parcial" value={summary.parcial} tone="warning" />
          <StatCard label="Ya entendieron" value={summary.entendio} tone="success" />
        </View>

        <Text style={styles.sectionTitle}>Preguntas por tema</Text>
        {!loading && topics.length === 0 ? <Text style={styles.helper}>Aún no hay preguntas por tema para esta asignación.</Text> : null}
        {topics.map((topic) => (
          <View key={topic.topicId} style={styles.card}>
            <Text style={styles.cardTitle}>{topic.topicNombre}</Text>
            <Text style={styles.cardText}>Preguntas registradas: {topic.totalDudas}</Text>
          </View>
        ))}

      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: 'neutral' | 'success' | 'warning' | 'danger' }) {
  return (
    <View style={[styles.statCard, tone === 'success' ? styles.success : tone === 'warning' ? styles.warning : tone === 'danger' ? styles.danger : styles.neutral]}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  page: { padding: 16, paddingBottom: 24 },
  title: { color: colors.onSurface, fontSize: 22, fontWeight: '800', marginBottom: 4 },
  meta: { color: colors.onSurfaceVariant, fontSize: 13, marginBottom: 10 },
  helper: { color: colors.onSurfaceVariant, fontSize: 12, marginBottom: 8 },
  error: { color: colors.primary, fontSize: 12, marginBottom: 8 },
  sectionTitle: { color: colors.primary, fontSize: 17, fontWeight: '800', marginBottom: 8, marginTop: 8 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  statCard: { borderRadius: 12, minWidth: '48%', padding: 10 },
  neutral: { backgroundColor: '#eaf2fb' },
  success: { backgroundColor: '#e8f6ea' },
  warning: { backgroundColor: '#fff3d6' },
  danger: { backgroundColor: '#f8e2e7' },
  statLabel: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600' },
  statValue: { color: colors.onSurface, fontSize: 20, fontWeight: '800', marginTop: 3 },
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
});
