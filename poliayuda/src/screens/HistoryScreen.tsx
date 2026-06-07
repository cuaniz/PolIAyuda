import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/src/components/BottomNavBar';
import { RecentActivityItem } from '@/src/components/RecentActivityItem';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

export default function HistoryScreen() {
  const router = useRouter();
  const { getHistoryForCurrentStudent, logout } = useAppState();
  const [rows, setRows] = useState<
    {
      question_id: string;
      pregunta: string;
      subject_nombre: string;
      topic_nombre: string;
      tipo_respuesta: string;
      status: string;
      estado_comprension: string | null;
      comentario: string | null;
    }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const result = await getHistoryForCurrentStudent();
        if (active) setRows(result);
      } catch {
        if (active) setError('No se pudo cargar el historial.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [getHistoryForCurrentStudent]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.page}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={styles.headerRow}>
             <Text style={styles.title}>Historial</Text>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={() => {
                logout();
                router.replace('/login');
              }}>
              <Text style={styles.logoutText}>Cerrar sesión</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.caption}>Tus dudas guardadas, con la materia, el tema y cómo te fue después de la respuesta.</Text>
          {loading ? <Text style={styles.metaLine}>Cargando historial...</Text> : null}
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          {rows.length === 0 ? <RecentActivityItem kind="Sin registros" title="No hay preguntas todavía" /> : null}
          {rows.map((row) => (
            <View key={row.question_id} style={styles.historyCard}>
              <RecentActivityItem
                kind={`${row.subject_nombre ?? 'Materia'} - ${row.topic_nombre ?? 'Tema'}`}
                title={row.pregunta}
              />
              <Text style={styles.metaLine}>Respuesta usada: {formatAnswerMode(row.tipo_respuesta)}</Text>
              <Text style={styles.metaLine}>Seguimiento: {formatStatus(row.status)}</Text>
              {row.estado_comprension ? <Text style={styles.metaLine}>Cómo te fue: {formatComprehension(row.estado_comprension)}</Text> : null}
              {row.comentario ? <Text style={styles.metaLine}>Tu comentario: {row.comentario}</Text> : null}
            </View>
          ))}
        </ScrollView>

        <BottomNavBar
          activeTab="historial"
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

function formatAnswerMode(value: string | null) {
  if (value === 'online') return 'Respuesta en línea';
  if (value === 'offline') return 'Guía local sin internet';
  return 'Pendiente';
}

function formatStatus(value: string | null) {
if (value === 'respondida_ia') return 'Respondida con ayuda conectada';
if (value === 'local') return 'Respondida con contenido local';
if (value === 'feedback_recibido') return 'Retroalimentación recibida';
return 'Registrada';
}

function formatComprehension(value: string | null) {
if (value === 'entendio') return 'Ya entendí';
if (value === 'parcial') return 'Más o menos';
if (value === 'no_entendio') return 'Sigo con duda';
return 'Sin retroalimentación todavía';
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  title: {
    color: colors.primary,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  page: { flex: 1, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  content: { paddingBottom: 14 },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  caption: { color: colors.onSurfaceVariant, fontSize: 13, marginBottom: 10, marginTop: 6 },
  historyCard: { marginBottom: 8 },
  metaLine: { color: colors.onSurfaceVariant, fontSize: 12, marginTop: 2 },
  errorText: { color: colors.primary, fontSize: 12, marginBottom: 8 },
  logoutButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  logoutText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
});
