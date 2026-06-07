import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppLogo } from '@/src/components/AppLogo';
import { useAppState } from '@/src/state/app-state';
import { colors } from '@/src/theme/colors';

export default function LoginScreen() {
  const [boleta, setBoleta] = useState('');
  const [empleado, setEmpleado] = useState('');
  const [role, setRole] = useState<'estudiante' | 'profesor'>('estudiante');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { loginStudent, loginTeacher, initialized } = useAppState();

  const handleLogin = async () => {
    if (!initialized || loading) return;
    setError('');
    setLoading(true);
    try {
      if (role === 'estudiante') {
        const student = await loginStudent(boleta.trim());
        if (!student) {
          setError('Boleta no encontrada. Usa 202401001 para demo.');
          return;
        }
        router.replace('/(tabs)');
        return;
      }
      const teacher = await loginTeacher(empleado.trim());
      if (!teacher) {
        setError('Número de empleado no encontrado. Usa IPN-7001 para demo.');
        return;
      }
      router.replace('/teacher');
    } catch {
      setError('No se pudo iniciar sesión. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <Image source={require('@/src/img/logo.jpeg')} style={styles.logo} resizeMode="contain" />
            <AppLogo size="large" />
          </View>

          <Text style={styles.subtitle}>Acceso por rol</Text>

          <View style={styles.roleRow}>
            <TouchableOpacity style={[styles.roleBtn, role === 'estudiante' && styles.roleActive]} onPress={() => setRole('estudiante')}>
              <Text style={[styles.roleText, role === 'estudiante' && styles.roleTextActive]}>Estudiante</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.roleBtn, role === 'profesor' && styles.roleActive]} onPress={() => setRole('profesor')}>
              <Text style={[styles.roleText, role === 'profesor' && styles.roleTextActive]}>Profesor</Text>
            </TouchableOpacity>
          </View>

          {role === 'estudiante' ? (
            <TextInput
              value={boleta}
              onChangeText={setBoleta}
              placeholder="Boleta"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />
          ) : (
            <TextInput
              value={empleado}
              onChangeText={setEmpleado}
              placeholder="Número de empleado"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />
          )}

          {!initialized ? <Text style={styles.infoText}>Preparando datos locales...</Text> : null}
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity style={[styles.enterBtn, (!initialized || loading) && styles.enterBtnDisabled]} onPress={handleLogin}>
            <Text style={styles.enterText}>{loading ? 'Entrando...' : 'Entrar'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: colors.background, flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  hero: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logo: {
    height: 150,
    marginBottom: 12,
    width: 150,
  },
  subtitle: {
    color: colors.onSurfaceVariant,
    fontSize: 14,
    marginBottom: 14,
    textAlign: 'center',
  },
  roleRow: { flexDirection: 'row', gap: 8, justifyContent: 'center', marginBottom: 14 },
  roleBtn: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  roleActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  roleText: { color: colors.onSurface, fontSize: 13, fontWeight: '700' },
  roleTextActive: { color: colors.onPrimary },
  input: {
    backgroundColor: colors.surfaceContainerLow,
    borderColor: colors.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    color: colors.onSurface,
    fontSize: 15,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    marginBottom: 8,
    textAlign: 'center',
  },
  infoText: {
    color: colors.onSurfaceVariant,
    fontSize: 12,
    marginBottom: 8,
    textAlign: 'center',
  },
  enterBtn: {
    alignItems: 'center',
    backgroundColor: colors.secondary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  enterBtnDisabled: {
    opacity: 0.6,
  },
  enterText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
});
