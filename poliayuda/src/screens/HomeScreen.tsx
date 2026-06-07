import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/src/components/BottomNavBar';
import { RecentActivityItem } from '@/src/components/RecentActivityItem';
import { SearchBar } from '@/src/components/SearchBar';
import { TopAppBar } from '@/src/components/TopAppBar';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

const chips = ['Factorización', 'Leyes de exponentes', 'Comprensión lectora'];

export default function HomeScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<{ question_id: string; pregunta: string; subject_nombre: string; tipo_respuesta: string }[]>([]);
  const [searchResults, setSearchResults] = useState<{ id: string; nombre: string; subjectNombre: string; subjectId: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { getCurrentStudent, isOnline, getHistoryForCurrentStudent, searchTopics } = useAppState();

  const student = getCurrentStudent();

  useEffect(() => {
    if (!student) router.replace('/login');
  }, [router, student]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const h = await getHistoryForCurrentStudent();
        if (active) {
          setHistory(h);
        }
      } catch {
        if (active) setError('No se pudo cargar la información del inicio.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [getHistoryForCurrentStudent]);

  useEffect(() => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const results = await searchTopics(query.trim());
      setSearchResults(results);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, searchTopics]);

  const subtitle = useMemo(
    () => `${student?.semestre ?? '-'} semestre  |  ${student?.grupo ?? '-'}  |  ${student?.turno ?? '-'}`,
    [student?.grupo, student?.semestre, student?.turno]
  );

  const normalizedQuery = query.trim().toLowerCase();

  const filteredHistory = useMemo(() => {
    if (searchResults.length > 0) return [];
    if (!normalizedQuery) return history;
    return history.filter(
      (item) =>
        item.pregunta.toLowerCase().includes(normalizedQuery) ||
        (item.subject_nombre ?? '').toLowerCase().includes(normalizedQuery)
    );
  }, [history, normalizedQuery, searchResults.length]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.page}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <TopAppBar title="PolIAyuda" isOnline={isOnline} />

          <Text style={styles.greeting}>¡Hola, {student?.nombre ?? 'Estudiante'}!</Text>
          <Text style={styles.studentMeta}>{subtitle}</Text>
          <Text style={styles.subheading}>¿Qué vamos a dominar hoy?</Text>
          {loading ? <Text style={styles.studentMeta}>Cargando información...</Text> : null}
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Busca temas, fórmulas o haz una pregunta..."
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsRow}>
            {chips.map((chip) => (
              <TouchableOpacity key={chip} style={styles.chipButton} onPress={() => setQuery(chip)}>
                <Text style={styles.chipText}>{chip}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {searchResults.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Temas encontrados</Text>
              {searchResults.map((result) => (
                <TouchableOpacity
                  key={result.id}
                  style={styles.searchResult}
                  onPress={() => router.push(`/topics?subjectId=${result.subjectId}`)}
                >
                  <Text style={styles.searchResultName}>{result.nombre}</Text>
                  <Text style={styles.searchResultSubject}>{result.subjectNombre}</Text>
                </TouchableOpacity>
              ))}
            </>
          )}

          {searchResults.length === 0 && (
            <>
              <TouchableOpacity style={styles.subjectsLink} onPress={() => router.push('/(tabs)/subjects')}>
                <Text style={styles.subjectsLinkText}>Ir a materias</Text>
              </TouchableOpacity>

              <Text style={styles.sectionTitle}>Actividad reciente</Text>
              {history.length === 0 ? <RecentActivityItem kind="Sin actividad" title="Todavía no hay preguntas" /> : null}
              {!loading && history.length > 0 && filteredHistory.length === 0 ? (
                <RecentActivityItem kind="Sin resultados" title="No hay actividad que coincida con tu búsqueda" />
              ) : null}
              {filteredHistory.slice(0, 3).map((item) => (
                <RecentActivityItem
                  key={item.question_id}
                  kind={`${item.subject_nombre ?? 'Materia'} - ${item.tipo_respuesta ?? 'offline'}`}
                  title={item.pregunta}
                />
              ))}
            </>
          )}
        </ScrollView>

        <BottomNavBar
          activeTab="inicio"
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
  safeArea: {
    backgroundColor: colors.background,
    flex: 1,
  },
  page: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  scrollContent: {
    paddingBottom: 14,
  },
  greeting: {
    color: colors.onSurface,
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 4,
  },
  studentMeta: {
    color: colors.onSurfaceVariant,
    fontSize: 12,
    marginBottom: 6,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    marginBottom: 8,
  },
  subheading: {
    color: colors.onSurfaceVariant,
    fontSize: 16,
    marginBottom: 14,
  },
  chipsRow: {
    marginBottom: 18,
  },
  chipButton: {
    backgroundColor: colors.primaryFixed,
    borderRadius: 999,
    marginRight: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: {
    color: colors.onPrimaryFixed,
    fontSize: 12,
    fontWeight: '700',
  },
  subjectsLink: {
    alignItems: 'center',
    backgroundColor: colors.primaryContainer,
    borderRadius: 14,
    marginBottom: 18,
    paddingVertical: 12,
  },
  subjectsLinkText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  sectionTitle: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 10,
    marginTop: 2,
  },
  searchResult: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    padding: 12,
  },
  searchResultName: {
    color: colors.onSurface,
    fontSize: 15,
    fontWeight: '700',
  },
  searchResultSubject: {
    color: colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2,
  },
});
