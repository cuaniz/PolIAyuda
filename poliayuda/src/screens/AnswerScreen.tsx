import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TopAppBar } from '@/src/components/TopAppBar';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

export default function AnswerScreen() {
  const router = useRouter();
  const { questionId } = useLocalSearchParams<{ questionId?: string }>();
  const { getRenderedAnswer, getQuestionById, isOnline, getCurrentStudent, saveFeedback } = useAppState();
  const [comentario, setComentario] = useState('');
  const [selected, setSelected] = useState<'entendio' | 'parcial' | 'no_entendio' | null>(null);
  const [answer, setAnswer] = useState<{ mode: 'offline' | 'online'; text: string } | null>(null);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const student = getCurrentStudent();

  const answerSections = answer?.text
    ? answer.text
        .split('\n\n')
        .map((section) => section.trim())
        .filter(Boolean)
    : [];

  const shouldRenderSections = answerSections.some((section) => section.includes(':'));

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!questionId) return;
      setLoading(true);
      setError('');
      try {
        const [result, questionRow] = await Promise.all([getRenderedAnswer(questionId), getQuestionById(questionId)]);
        if (active) {
          setAnswer(result);
          setQuestion(questionRow?.pregunta ?? '');
        }
      } catch {
        if (active) setError('No se pudo cargar la respuesta.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [getQuestionById, getRenderedAnswer, questionId]);

  const handleFeedbackSelection = (estado: 'entendio' | 'parcial' | 'no_entendio') => {
    setSelected(estado);
    setSaved(false);
  };

  const handleSubmitFeedback = async () => {
    if (saving) return;
    if (!selected) {
      setError('Selecciona un estado antes de enviar.');
      return;
    }
    if (!questionId || !student) {
      setError('No se encontró la pregunta o el estudiante para guardar la retroalimentación.');
      return;
    }
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await saveFeedback({
        question_id: questionId,
        student_id: student.id,
        estado_comprension: selected,
        comentario,
      });
      setSaved(true);
      setTimeout(() => router.replace('/(tabs)'), 1200);
    } catch {
      setError('No se pudo guardar la retroalimentación.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex} keyboardVerticalOffset={90}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <TopAppBar title="Respuesta" isOnline={isOnline} showBack onBackPress={() => router.back()} />
        <View style={styles.card}>
          <Text style={styles.kind}>Tu duda</Text>
          <Text style={styles.question}>{question || 'Cargando pregunta...'}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.kind}>{answer?.mode === 'online' ? 'Respuesta en línea' : 'Guía local sin internet'}</Text>
          {loading ? <Text style={styles.answer}>Cargando respuesta...</Text> : null}
          {!loading && shouldRenderSections
            ? answerSections.map((section, index) => {
                const [title, ...content] = section.split('\n');
                const sectionTitle = title.trim();
                return (
                  <View key={`${sectionTitle}-${index}`} style={styles.answerSection}>
                    <Text style={styles.answerSectionTitle}>{sectionTitle}</Text>
                    <Text style={styles.answer}>{content.join('\n')}</Text>
                  </View>
                );
              })
            : null}
          {!loading && !shouldRenderSections ? <Text style={styles.answer}>{answer?.text ?? 'No hay respuesta disponible.'}</Text> : null}
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Text style={styles.feedbackLabel}>¿Qué tanto te ayudó la explicación?</Text>
        <View style={styles.feedbackRow}>
          <TouchableOpacity
            style={[styles.feedbackBtn, selected === 'entendio' && styles.feedbackBtnActive]}
            onPress={() => handleFeedbackSelection('entendio')}>
            <Text style={styles.feedbackTxt}>Ya entendí</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.feedbackBtn, selected === 'parcial' && styles.feedbackBtnActive]}
            onPress={() => handleFeedbackSelection('parcial')}>
            <Text style={styles.feedbackTxt}>Más o menos</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.feedbackBtn, selected === 'no_entendio' && styles.feedbackBtnActive]}
            onPress={() => handleFeedbackSelection('no_entendio')}>
            <Text style={styles.feedbackTxt}>Sigo con duda</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          value={comentario}
          onChangeText={setComentario}
          placeholder="Comentario opcional para tu docente"
          placeholderTextColor={colors.onSurfaceVariant}
          style={styles.commentInput}
        />
        <TouchableOpacity
          style={[styles.submitButton, (!selected || saving) && styles.submitButtonDisabled]}
          onPress={handleSubmitFeedback}
          disabled={!selected || saving}>
          <Text style={styles.submitButtonText}>{saving ? 'Guardando...' : 'Guardar cómo me fue'}</Text>
        </TouchableOpacity>
        {saving ? <Text style={styles.savingText}>Guardando tu respuesta...</Text> : null}
        {saved ? <Text style={styles.savedText}>Listo, tu docente podrá ver este seguimiento.</Text> : null}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  flex: { flex: 1 },
  page: { padding: 16, paddingBottom: 28 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 14,
    padding: 12,
  },
  kind: { color: colors.secondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
  question: { color: colors.onSurface, fontSize: 15, fontWeight: '700', lineHeight: 21 },
  answer: { color: colors.onSurface, fontSize: 15, lineHeight: 22 },
  answerSection: { marginTop: 8 },
  answerSectionTitle: { color: colors.primary, fontSize: 13, fontWeight: '800', marginBottom: 4 },
  feedbackLabel: { color: colors.onSurface, fontSize: 14, fontWeight: '700', marginBottom: 10 },
  error: { color: colors.primary, fontSize: 12, marginBottom: 8 },
  feedbackRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  feedbackBtn: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  feedbackBtnActive: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  feedbackTxt: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  commentInput: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.onSurface,
    fontSize: 14,
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  submitButton: {
    alignItems: 'center',
    backgroundColor: colors.secondary,
    borderRadius: 12,
    marginTop: 12,
    paddingVertical: 12,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  savingText: { color: colors.onSurfaceVariant, fontSize: 12, marginTop: 8 },
  savedText: { color: colors.secondary, fontSize: 12, marginTop: 8 },
});
