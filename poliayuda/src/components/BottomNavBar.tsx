import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { colors } from '@/src/theme/colors';

type NavTab = 'inicio' | 'materias' | 'historial';

type BottomNavBarProps = {
  activeTab: NavTab;
  onPressTab: (tab: NavTab) => void;
};

const tabConfig: { key: NavTab; label: string; icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'inicio', label: 'Inicio', icon: 'home-outline', iconActive: 'home' },
  { key: 'materias', label: 'Materias', icon: 'book-outline', iconActive: 'book' },
  { key: 'historial', label: 'Historial', icon: 'time-outline', iconActive: 'time' },
];

export function BottomNavBar({ activeTab, onPressTab }: BottomNavBarProps) {
  return (
    <View style={styles.container}>
      {tabConfig.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <TouchableOpacity key={tab.key} style={[styles.button, isActive && styles.buttonActive]} onPress={() => onPressTab(tab.key)}>
            <Ionicons name={isActive ? tab.iconActive : tab.icon} size={22} color={isActive ? colors.onPrimary : colors.onSurfaceVariant} />
            <Text style={[styles.label, isActive && styles.labelActive]}>{tab.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surfaceContainer,
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 8,
  },
  button: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    paddingVertical: 6,
  },
  buttonActive: {
    backgroundColor: colors.primary,
  },
  label: {
    color: colors.onSurfaceVariant,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  labelActive: {
    color: colors.onPrimary,
  },
});
