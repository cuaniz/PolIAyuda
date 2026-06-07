import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopAppBar } from '@/src/components/TopAppBar';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

export default function QuestionScreen() {
  const [pregunta, setPregunta] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const { subjectId, topicId } = useLocalSearchParams<{ subjectId?: string; topicId?: string }>();
  const { getCurrentStudent, createQuestionWithRelations, isOnline } = useAppState();
  const { getSubjectsForCurrentStudent, getTopicsBySubject } = useAppState();
  const [context, setContext] = useState({ subject: 'Materia', topic: 'Tema' });

  const student = getCurrentStudent();

  useEffect(() => {
    let active = true;
    const loadContext = async () => {
      if (!subjectId || !topicId) return;
      const [subjects, topics] = await Promise.all([getSubjectsForCurrentStudent(), getTopicsBySubject(subjectId)]);
      if (!active) return;
      setContext({
        subject: subjects.find((subject) => subject.id === subjectId)?.nombre ?? 'Materia',
        topic: topics.find((topic) => topic.id === topicId)?.nombre ?? 'Tema',
      });
    };
    loadContext();
    return () => {
      active = false;
    };
  }, [getSubjectsForCurrentStudent, getTopicsBySubject, subjectId, topicId]);

  const handleSubmit = async () => {
    if (submitting) return;
    if (!student?.id || !subjectId || !topicId) {
      setError('Faltan datos de estudiante, materia o tema. Regresa y selecciona de nuevo.');
      return;
    }
    if (!pregunta.trim()) {
      setError('Escribe tu pregunta antes de enviar.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const result = await createQuestionWithRelations({
        pregunta: pregunta.trim(),
        student_id: student.id,
        subject_id: subjectId,
        topic_id: topicId,
      });
      router.push(`/answer?questionId=${result.questionId}`);
    } catch {
      setError('No se pudo enviar la pregunta. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.page}>
        <TopAppBar title="Haz tu pregunta" isOnline={isOnline} showBack onBackPress={() => router.back()} />
        <View style={styles.contextCard}>
          <Text style={styles.contextLabel}>Estás preguntando sobre</Text>
          <Text style={styles.contextTitle}>{context.subject}</Text>
          <Text style={styles.contextText}>Tema: {context.topic}</Text>
          <Text style={styles.contextText}>{isOnline ? 'Modo en línea: intentaremos darte una respuesta conectada.' : 'Modo sin internet: recibirás una explicación local guardada.'}</Text>
        </View>
        <Text style={styles.label}>Tu duda</Text>
        <TextInput
          value={pregunta}
          onChangeText={setPregunta}
          placeholder="Ej. No entiendo cómo empezar este ejercicio..."
          placeholderTextColor={colors.onSurfaceVariant}
          style={styles.input}
          multiline
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity style={[styles.button, submitting && styles.buttonDisabled]} onPress={handleSubmit}>
          <Text style={styles.buttonText}>{submitting ? 'Buscando ayuda...' : 'Enviar mi duda'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  page: { padding: 16 },
  contextCard: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
    padding: 12,
  },
  contextLabel: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600', marginBottom: 3 },
  contextTitle: { color: colors.onSurface, fontSize: 17, fontWeight: '800', marginBottom: 3 },
  contextText: { color: colors.onSurfaceVariant, fontSize: 13, lineHeight: 18 },
  label: { color: colors.onSurface, fontSize: 14, fontWeight: '700', marginBottom: 8 },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    color: colors.onSurface,
    fontSize: 15,
    minHeight: 130,
    padding: 12,
    textAlignVertical: 'top',
  },
  error: { color: colors.primary, fontSize: 12, marginTop: 8 },
  button: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 12,
    marginTop: 14,
    paddingVertical: 12,
  },
  buttonText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
  buttonDisabled: { opacity: 0.7 },
});
