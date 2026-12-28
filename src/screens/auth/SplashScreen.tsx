import React, { useEffect, useRef } from 'react';
import { View, Text, Image, StyleSheet, Animated, StatusBar } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import { useT } from '../../i18n';

const SPLASH_LOGO = require('../../../assets/splash-logo.png');

type Props = NativeStackScreenProps<RootStackParams, 'Splash'>;

export const SplashScreen: React.FC<Props> = ({ navigation }) => {
  const t = useT();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.88)).current;
  const loadApiBaseUrl = useAppStore(state => state.loadApiBaseUrl);
  const loadToken = useAppStore(state => state.loadToken);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 6,
        useNativeDriver: true,
      }),
    ]).start();

    loadApiBaseUrl();
    loadToken();

    const t = setTimeout(() => navigation.replace('PublicLanding'), 1800);
    return () => clearTimeout(t);
  }, []);

  return (
    <LinearGradient
      colors={['#0A3A82', '#104698', '#07224E']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.container}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />

      {/* Subtle ambient coastal rings */}
      <View style={styles.ringLarge} />
      <View style={styles.ringSmall} />

      <Animated.View style={[styles.content, { opacity, transform: [{ scale }] }]}>
        <View style={styles.logoCard}>
          <Image
            source={SPLASH_LOGO}
            style={styles.splashLogo}
            resizeMode="contain"
            accessibilityLabel="SarwaMart"
          />
        </View>

        <View style={styles.taglinePill}>
          <View style={styles.amberDot} />
          <Text style={styles.tagline}>{t('FRESH FROM THE SOURCE')}</Text>
        </View>
      </Animated.View>

      <Text style={styles.footerText}>{t('Direct Seafood & Aqua Trade Network')}</Text>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ringLarge: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  ringSmall: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 1,
    borderColor: 'rgba(252,211,77,0.12)',
  },
  content: {
    alignItems: 'center',
    gap: 20,
  },
  logoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 8,
  },
  splashLogo: {
    width: 248,
    height: 167,
  },
  taglinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
  },
  amberDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: T.amber,
  },
  tagline: {
    fontSize: 11.5,
    color: '#FFFFFF',
    letterSpacing: 2.2,
    fontWeight: '800',
  },
  footerText: {
    position: 'absolute',
    bottom: 42,
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.3,
  },
});
