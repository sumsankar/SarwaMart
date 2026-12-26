import React from 'react';
import { View, StyleSheet } from 'react-native';
import { T } from '../../constants/tokens';

interface Props {
  value: string;
  length?: number;
  error?: boolean;
}

export const PINDots: React.FC<Props> = ({ value, length = 4, error = false }) => (
  <View style={styles.row}>
    {Array.from({ length }).map((_, i) => {
      const filled = i < value.length;
      const isActive = i === value.length;
      return (
        <View
          key={i}
          style={[
            styles.slot,
            isActive && styles.slotActive,
            filled && styles.slotFilled,
            error && styles.slotError,
          ]}
        >
          <View
            style={[
              styles.dot,
              filled && styles.dotFilled,
              error && filled && styles.dotError,
            ]}
          />
        </View>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  slot: {
    width: 44,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotActive: {
    borderColor: T.amber,
    backgroundColor: '#FFFBEB',
  },
  slotFilled: {
    borderColor: T.navy,
    backgroundColor: '#EFF6FF',
  },
  slotError: {
    borderColor: T.danger,
    backgroundColor: '#FEF2F2',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'transparent',
  },
  dotFilled: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: T.navy,
  },
  dotError: {
    backgroundColor: T.danger,
  },
});
