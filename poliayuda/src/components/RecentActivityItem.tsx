import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/src/theme/colors';

type RecentActivityItemProps = {
  kind: string;
  title: string;
};

export function RecentActivityItem({ kind, title }: RecentActivityItemProps) {
  return (
    <View style={styles.item}>
      <Text style={styles.kind}>{kind}</Text>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  item: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
    padding: 12,
  },
  kind: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 3,
  },
  title: {
    color: colors.onSurface,
    fontSize: 14,
    fontWeight: '500',
  },
});
