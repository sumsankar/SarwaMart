import React from 'react';
import { Image } from 'react-native';

interface Props {
  width?: number;
  dark?: boolean;
}

export const Logo: React.FC<Props> = ({ width = 156 }) => (
  <Image
    source={require('../../../assets/logo.png')}
    style={{ width, height: Math.round(width * 0.36) }}
    resizeMode="contain"
  />
);
