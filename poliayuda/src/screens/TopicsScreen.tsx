import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopAppBar } from '@/src/components/TopAppBar';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

export default function TopicsScreen() {
  const router = useRouter();
  const { subjectId } = useLocalSearchParams<{ subjectId?: string }>();
  const { getTopicsBySubject, getSubjectsForCurrentStudent, isOnline } = useAppState();
  const [selectedSubject, setSelectedSubject] = useState<{ id: string; nombre: string } | null>(null);
  const [topics, setTopics] = useState<
    {
      id: string;
      nombre: string;
      contenido_local: string;
      ejemplo_local: string;
      errores_comunes: string;
      guia_emergencia: string;
    }[]
  >([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const subjects = await getSubjectsForCurrentStudent();
        const selectedSubjectId = subjectId ?? subjects[0]?.id ?? '';
        setSelectedSubjectId(selectedSubjectId);
        if (!selectedSubjectId) {
          if (active) {
            setTopics([]);
            setSelectedSubject(null);
          }
          return;
        }
        if (active) setSelectedSubject(subjects.find((s) => s.id === selectedSubjectId) ?? null);
        const topicRows = await getTopicsBySubject(selectedSubjectId);
        if (active) setTopics(topicRows);
      } catch {
        if (active) setError('No se pudieron cargar los temas.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [getSubjectsForCurrentStudent, getTopicsBySubject, subjectId]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <TopAppBar
          title={`Temas de ${selectedSubject?.nombre ?? 'Materia'}`}
          isOnline={isOnline}
          showBack
          onBackPress={() => router.push('/(tabs)/subjects')}
        />
        <Text style={styles.meta}>{isOnline ? 'Estás en línea: si preguntas ahora se intentará usar ayuda conectada.' : 'Estás sin internet: la app usará la guía local guardada.'}</Text>
        <Text style={styles.meta}>Toca un tema para ver su contenido y poder preguntar.</Text>
        {loading ? <Text style={styles.meta}>Cargando temas...</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!loading && !error && topics.length === 0 ? <Text style={styles.meta}>No hay temas disponibles para esta materia.</Text> : null}
        {topics.map((topic) => {
          const isExpanded = expandedId === topic.id;
          return (
            <View key={topic.id} style={styles.topic}>
              <TouchableOpacity
                style={styles.topicHeader}
                onPress={() => setExpandedId(isExpanded ? null : topic.id)}
                activeOpacity={0.6}
              >
                <Text style={styles.topicName}>{topic.nombre}</Text>
                <Text style={styles.chevron}>{isExpanded ? '▲' : '▼'}</Text>
              </TouchableOpacity>
              {isExpanded && (
                <View style={styles.topicBody}>
                  <Text style={styles.topicLabel}>Guía rápida</Text>
                  <Text style={styles.topicText}>{topic.contenido_local}</Text>
                  <Text style={styles.topicLabel}>Ejemplo</Text>
                  <Text style={styles.topicText}>{topic.ejemplo_local}</Text>
                  <Text style={styles.topicLabel}>Ojo con esto</Text>
                  <Text style={styles.topicText}>{topic.errores_comunes}</Text>
                  <Text style={styles.topicLabel}>Si estás atorado</Text>
                  <Text style={styles.topicText}>{topic.guia_emergencia}</Text>
                  <TouchableOpacity
                    style={styles.askButton}
                    onPress={() => router.push(`/question?subjectId=${selectedSubjectId}&topicId=${topic.id}`)}
                  >
                    <Text style={styles.askButtonText}>Hacer pregunta sobre este tema</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  content: { padding: 16 },
  meta: { color: colors.onSurfaceVariant, fontSize: 13, marginBottom: 10 },
  error: { color: colors.primary, fontSize: 12, marginBottom: 10 },
  topic: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
    overflow: 'hidden',
  },
  topicHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 14,
  },
  topicName: { color: colors.onSurface, fontSize: 15, fontWeight: '700', flex: 1 },
  chevron: { color: colors.onSurfaceVariant, fontSize: 12, marginLeft: 8 },
  topicBody: { paddingHorizontal: 14, paddingBottom: 14 },
  topicLabel: { color: colors.primary, fontSize: 12, fontWeight: '700', marginTop: 10 },
  topicText: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18, marginTop: 2 },
  askButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 10,
    marginTop: 14,
    paddingVertical: 10,
  },
  askButtonText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
});
