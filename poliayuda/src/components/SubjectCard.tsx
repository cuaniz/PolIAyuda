import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { colors } from '@/src/theme/colors';

type SubjectCardProps = {
  name: string;
  subtitle: string;
  progress?: number;
  status?: string;
  actionLabel?: string;
  onPress?: () => void;
};

export function SubjectCard({ name, subtitle, progress, status, actionLabel, onPress }: SubjectCardProps) {
  const content = (
    <>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>

      {typeof progress === 'number' ? (
        <View style={styles.progressBlock}>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(100, progress))}%` }]} />
          </View>
          <Text style={styles.progressText}>Progreso {progress}%</Text>
        </View>
      ) : null}

      <View style={styles.bottomRow}>
        {status ? <Text style={styles.status}>{status}</Text> : <View />}
        {actionLabel ? (
          <TouchableOpacity style={styles.actionButton} onPress={onPress}>
            <Text style={styles.actionText}>{actionLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity style={styles.card} onPress={onPress}>
        {content}
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.card}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 12,
    padding: 14,
  },
  name: {
    color: colors.onSurface,
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    color: colors.onSurfaceVariant,
    fontSize: 14,
  },
  progressBlock: {
    marginTop: 12,
  },
  progressTrack: {
    backgroundColor: colors.outlineVariant,
    borderRadius: 999,
    height: 8,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: colors.secondary,
    height: '100%',
  },
  progressText: {
    color: colors.onSurfaceVariant,
    fontSize: 12,
    marginTop: 6,
  },
  bottomRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  status: {
    color: colors.secondary,
    fontSize: 12,
    fontWeight: '700',
  },
  actionButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  actionText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
});
