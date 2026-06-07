import { Redirect } from 'expo-router';

import { useAppState } from '@/src/state/app-state';

export default function Index() {
  const { initialized, session } = useAppState();

  if (!initialized) return null;
  if (session.userType === 'estudiante') return <Redirect href="/(tabs)" />;
  if (session.userType === 'profesor') return <Redirect href="/teacher" />;
  return <Redirect href="/login" />;
}
