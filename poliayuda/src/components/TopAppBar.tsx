import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { AppLogo } from '@/src/components/AppLogo';
import { colors } from '@/src/theme/colors';

type TopAppBarProps = {
  title: string;
  isOnline: boolean;
  showBack?: boolean;
  onBackPress?: () => void;
  onToggleConnection?: () => void;
};

export function TopAppBar({ title, isOnline, showBack = false, onBackPress, onToggleConnection }: TopAppBarProps) {
  return (
    <View style={styles.container}>
      <View style={styles.leftGroup}>
        {showBack ? (
          <TouchableOpacity style={styles.backButton} onPress={onBackPress}>
            <Text style={styles.backText}>Atrás</Text>
          </TouchableOpacity>
        ) : null}
        {title === 'PolIAyuda' ? <AppLogo /> : <Text style={styles.title}>{title}</Text>}
      </View>
      <TouchableOpacity style={[styles.badge, isOnline ? styles.online : styles.offline]} onPress={onToggleConnection}>
        <Text style={styles.badgeText}>{isOnline ? 'En línea' : 'Sin internet'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  leftGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
  },
  backButton: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 9,
    borderWidth: 1,
    marginRight: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  backText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    color: colors.primary,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  online: {
    backgroundColor: colors.secondary,
  },
  offline: {
    backgroundColor: colors.onSurfaceVariant,
  },
  badgeText: {
    color: colors.onPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
