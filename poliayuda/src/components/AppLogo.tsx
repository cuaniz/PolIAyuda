import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/src/theme/colors';

type AppLogoProps = {
  size?: 'large' | 'header';
};

export function AppLogo({ size = 'header' }: AppLogoProps) {
  const isLarge = size === 'large';

  return (
    <View accessibilityLabel="PolIAyuda" accessible style={styles.container}>
      <Text style={[styles.text, isLarge ? styles.largeText : styles.headerText]}>Pol</Text>
      <Text style={[styles.iaText, isLarge ? styles.largeIaText : styles.headerIaText]}>I</Text>
      <Text style={[styles.iaText, isLarge ? styles.largeIaText : styles.headerIaText]}>A</Text>
      <Text style={[styles.text, isLarge ? styles.largeText : styles.headerText]}>yuda</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
  },
  text: {
    color: colors.primary,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  headerText: {
    fontSize: 26,
  },
  largeText: {
    fontSize: 30,
  },
  iaText: {
    color: colors.secondary,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  headerIaText: {
    fontSize: 26,
  },
  largeIaText: {
    fontSize: 30,
  },
});
