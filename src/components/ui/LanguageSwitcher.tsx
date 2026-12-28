import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle } from 'react-native';
import { useLanguageStore } from '../../stores/languageStore';
import { LANGUAGES, t } from '../../i18n';
import { T } from '../../constants/tokens';

interface Props {
  compact?: boolean;
  dark?: boolean;
  style?: ViewStyle;
}

/**
 * Compact English / తెలుగు / हिन्दी switch (mirrors SarwaMart_UI-1 LanguageSwitcher).
 * Persists selection in AsyncStorage and updates all screens immediately.
 */
export const LanguageSwitcher: React.FC<Props> = ({ compact = false, dark = false, style }) => {
  const language = useLanguageStore(s => s.language);
  const setLanguage = useLanguageStore(s => s.setLanguage);

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('Language')}
      style={[
        styles.wrap,
        dark ? styles.wrapDark : styles.wrapLight,
        compact && styles.wrapCompact,
        style,
      ]}
    >
      {LANGUAGES.map(item => {
        const active = language === item.code;
        return (
          <TouchableOpacity
            key={item.code}
            activeOpacity={0.8}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.english}
            onPress={() => setLanguage(item.code)}
            style={[
              styles.btn,
              compact && styles.btnCompact,
              active && (dark ? styles.btnActiveDark : styles.btnActiveLight),
            ]}
          >
            <Text
              style={[
                styles.text,
                compact && styles.textCompact,
                dark ? styles.textDark : styles.textLight,
                active && (dark ? styles.textActiveDark : styles.textActiveLight),
              ]}
            >
              {compact ? item.short : item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 3,
    gap: 2,
  },
  wrapLight: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  wrapDark: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  wrapCompact: {
    borderRadius: 10,
    padding: 2,
  },
  btn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
  },
  btnActiveLight: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  btnActiveDark: {
    backgroundColor: '#FFFFFF',
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
  textCompact: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  textLight: {
    color: '#475569',
  },
  textDark: {
    color: 'rgba(255,255,255,0.88)',
  },
  textActiveLight: {
    color: T.navy,
    fontWeight: '900',
  },
  textActiveDark: {
    color: T.navy,
    fontWeight: '900',
  },
});
