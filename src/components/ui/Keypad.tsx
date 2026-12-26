import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { T } from '../../constants/tokens';

interface Props {
  onKey: (k: string) => void;
  disabled?: boolean;
}

const KEYS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', '⌫'],
];

const SUB_LETTERS: Record<string, string> = {
  '2': 'ABC',
  '3': 'DEF',
  '4': 'GHI',
  '5': 'JKL',
  '6': 'MNO',
  '7': 'PQRS',
  '8': 'TUV',
  '9': 'WXYZ',
};

export const Keypad: React.FC<Props> = ({ onKey, disabled = false }) => (
  <View style={styles.grid}>
    {KEYS.map((row, ri) => (
      <View key={ri} style={styles.row}>
        {row.map((k, ki) => {
          const isBack = k === '⌫';
          const isEmpty = !k;
          return (
            <TouchableOpacity
              key={ki}
              disabled={isEmpty || disabled}
              onPress={() => k && onKey(k)}
              style={[
                styles.key,
                isEmpty && styles.keyEmpty,
                isBack && styles.keyBack,
                disabled && !isEmpty && { opacity: 0.55 },
              ]}
              activeOpacity={0.65}
            >
              {k ? (
                <View style={styles.keyInner}>
                  <Text style={[styles.keyText, isBack && styles.keyBackText]}>{k}</Text>
                  {SUB_LETTERS[k] ? (
                    <Text style={styles.keySub}>{SUB_LETTERS[k]}</Text>
                  ) : null}
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  grid: { gap: 10, width: '100%' },
  row: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  key: {
    flex: 1,
    maxWidth: 96,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  keyEmpty: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    shadowOpacity: 0,
    elevation: 0,
  },
  keyBack: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  keyInner: { alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 22, fontWeight: '800', color: T.text1, lineHeight: 24 },
  keyBackText: { fontSize: 20, fontWeight: '700', color: T.navy },
  keySub: {
    fontSize: 9,
    fontWeight: '700',
    color: T.text3,
    letterSpacing: 0.8,
    marginTop: 1,
  },
});
