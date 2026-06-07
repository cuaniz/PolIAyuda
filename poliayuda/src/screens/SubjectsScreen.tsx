import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/src/components/BottomNavBar';
import { SubjectCard } from '@/src/components/SubjectCard';
import { TopAppBar } from '@/src/components/TopAppBar';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

export default function SubjectsScreen() {
  const router = useRouter();
  const { subjectId } = useLocalSearchParams<{ subjectId?: string }>();
  const { getSubjectsForCurrentStudent, getCurrentStudent, isOnline } = useAppState();
  const student = getCurrentStudent();
  const [subjects, setSubjects] = useState<{ id: string; nombre: string; semestre: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const rows = await getSubjectsForCurrentStudent();
        if (active) setSubjects(rows);
      } catch {
        if (active) setError('No se pudieron cargar las materias.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [getSubjectsForCurrentStudent]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.page}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <TopAppBar title="Materias" isOnline={isOnline} />
          <Text style={styles.meta}>{`Semestre ${student?.semestre ?? '-'} - Grupo ${student?.grupo ?? '-'}`}</Text>

          {loading ? <Text style={styles.meta}>Cargando materias...</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!loading && !error && subjects.length === 0 ? <Text style={styles.meta}>No hay materias para este semestre.</Text> : null}
          {subjects.map((subject) => (
            <SubjectCard
              key={subject.id}
              name={subject.nombre}
              subtitle={`Semestre: ${subject.semestre}`}
              status={subject.id === subjectId ? 'Seleccionada' : 'Disponible'}
              onPress={() => router.push(`/topics?subjectId=${subject.id}`)}
            />
          ))}

          <TouchableOpacity style={styles.back} onPress={() => router.push('/(tabs)')}>
            <Text style={styles.backText}>Volver al inicio</Text>
          </TouchableOpacity>
        </ScrollView>

        <BottomNavBar
          activeTab="materias"
          onPressTab={(tab) => {
            if (tab === 'inicio') router.push('/(tabs)');
            if (tab === 'materias') router.push('/(tabs)/subjects');
            if (tab === 'historial') router.push('/(tabs)/history');
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  page: { flex: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  content: { paddingBottom: 14 },
  meta: { color: colors.onSurfaceVariant, fontSize: 13, marginBottom: 10 },
  error: { color: colors.primary, fontSize: 12, marginBottom: 10 },
  back: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
    paddingVertical: 10,
  },
  backText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
});
