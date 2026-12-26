import React, { useState } from 'react';
import { View, Text, StyleSheet, Switch, Platform, ActivityIndicator, TouchableOpacity } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from "react-native-linear-gradient";
import { RootStackParams } from '../../navigation/RootNavigator';
import { Logo } from '../../components/ui/Logo';
import { PINDots } from '../../components/ui/PINDots';
import { Keypad } from '../../components/ui/Keypad';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';

type Props = NativeStackScreenProps<RootStackParams, 'PINSetup'>;

const getApiUrl = (endpoint: string, base: string) => {
  let resolvedBase = base.trim();
  if (resolvedBase.endsWith('/')) {
    resolvedBase = resolvedBase.slice(0, -1);
  }
  let cleanEndpoint = endpoint;
  if (!cleanEndpoint.startsWith('/')) {
    cleanEndpoint = `/${cleanEndpoint}`;
  }
  if (Platform.OS === 'android') {
    if (resolvedBase.includes('localhost')) {
      resolvedBase = resolvedBase.replace('localhost', '10.0.2.2');
    } else if (resolvedBase.includes('127.0.0.1')) {
      resolvedBase = resolvedBase.replace('127.0.0.1', '10.0.2.2');
    }
  }
  return `${resolvedBase}${cleanEndpoint}`;
};

export const PINSetupScreen: React.FC<Props> = ({ navigation, route }) => {
  const [step, setStep] = useState<'set' | 'confirm'>('set');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [biometric, setBiometric] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { role, token: storeToken, registeredPhone, apiBaseUrl, setToken, setLoggedIn, fetchUserProfile } = useAppStore();
  const tokenFromParams = route.params?.token;
  const phoneFromParams = route.params?.phone || registeredPhone;
  const mode = route.params?.mode || 'register';

  const current = step === 'set' ? pin : confirmPin;
  const setter = step === 'set' ? setPin : setConfirmPin;

  const extractSessionTokens = (json: any) => {
    const accessToken: string =
      json?.accessToken ||
      json?.access_token ||
      json?.token ||
      json?.jwt ||
      json?.jwtToken ||
      json?.data?.accessToken ||
      json?.data?.access_token ||
      json?.data?.token ||
      json?.result?.accessToken ||
      '';
    const refreshToken: string =
      json?.refreshToken ||
      json?.refresh_token ||
      json?.data?.refreshToken ||
      json?.result?.refreshToken ||
      '';
    return { accessToken, refreshToken };
  };

  const exchangePinForSessionToken = async (
    phone: string | undefined,
    finalPin: string
  ): Promise<{ accessToken: string; refreshToken: string }> => {
    if (!phone) return { accessToken: '', refreshToken: '' };
    try {
      const loginUrl = getApiUrl('/api/v1/auth/pin/login', apiBaseUrl);
      const loginRes = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin: finalPin }),
      });
      if (!loginRes.ok) return { accessToken: '', refreshToken: '' };
      const loginJson = await loginRes.json().catch(() => null);
      return extractSessionTokens(loginJson);
    } catch {
      return { accessToken: '', refreshToken: '' };
    }
  };

  const submitPinSetup = async (finalPin: string) => {
    setLoading(true);
    setError('');

    const targetUrl = getApiUrl('/api/v1/auth/pin/setup', apiBaseUrl);
    const otpOrAuthToken =
      tokenFromParams ||
      storeToken ||
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token')) ||
      undefined;

    const payload = {
      pin: finalPin,
    };

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (otpOrAuthToken) {
        headers['Authorization'] = otpOrAuthToken.startsWith('Bearer ')
          ? otpOrAuthToken
          : `Bearer ${otpOrAuthToken}`;
      }

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (response.ok || response.status === 200 || response.status === 204) {
        let sessionToken = '';
        let refreshToken = '';

        try {
          const text = await response.text();
          if (text) {
            const parsed = JSON.parse(text);
            const extracted = extractSessionTokens(parsed);
            sessionToken = extracted.accessToken;
            refreshToken = extracted.refreshToken;
          }
        } catch {
          // 204 or non-JSON body — fall through to PIN login exchange below
        }

        // If /auth/pin/setup did not return a session accessToken directly, sign in with the new PIN
        if (!sessionToken) {
          const exchanged = await exchangePinForSessionToken(phoneFromParams, finalPin);
          sessionToken = exchanged.accessToken;
          refreshToken = exchanged.refreshToken || refreshToken;
        }

        if (!sessionToken) {
          setLoading(false);
          setError('PIN was saved, but your session could not be started. Please sign in with your PIN.');
          setConfirmPin('');
          return;
        }

        await AsyncStorage.setItem('sm_access_token', sessionToken);
        await AsyncStorage.setItem('sm_auth_token', sessionToken);
        if (refreshToken) {
          await AsyncStorage.setItem('sm_refresh_token', refreshToken);
        }
        setToken(sessionToken);

        setLoading(false);

        if (mode === 'login') {
          fetchUserProfile(sessionToken);
          setLoggedIn(true);
          navigation.replace(role === 'buyer' ? 'BuyerTabs' : 'SellerTabs');
        } else {
          fetchUserProfile(sessionToken);
          navigation.replace('BusinessProfile', { token: sessionToken, phone: phoneFromParams });
        }
      } else {
        let apiErr = 'Unable to set up PIN. Please try again.';
        try {
          const text = await response.text();
          if (text) {
            const json = JSON.parse(text);
            apiErr = json.detail || json.message || json.title || apiErr;
          }
        } catch {
          // ignore parse error
        }
        setLoading(false);
        setError(apiErr);
        setConfirmPin('');
        if (response.status === 401) {
          setStep('set');
          setPin('');
        }
      }
    } catch (err) {
      console.warn('Error calling auth/pin/setup POST API:', err);
      setLoading(false);
      setError('Unable to reach the server. Please check your connection and try again.');
      setConfirmPin('');
    }
  };

  const handleKey = (k: string) => {
    if (loading) return;
    setError('');
    if (k === '⌫') {
      setter(p => p.slice(0, -1));
      return;
    }
    if (current.length >= 6) return;
    const next = current + k;
    setter(next);

    if (next.length === 6) {
      setTimeout(() => {
        if (step === 'set') {
          setStep('confirm');
        } else {
          if (next === pin) {
            submitPinSetup(next);
          } else {
            setError("PINs don't match. Please re-enter your 6-digit PIN.");
            setConfirmPin('');
          }
        }
      }, 150);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Top Hero Banner Header */}
      <LinearGradient colors={['#F8FAFC', '#FFFFFF']} style={styles.topHeader}>
        <View style={styles.headerRow}>
          <Logo width={120} dark />
          <View style={styles.securityBadge}>
            <Text style={styles.securityBadgeText}>🔒 Security Setup</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.body}>
        <Text style={styles.title}>
          {step === 'set' ? 'Setup Secure PIN' : 'Confirm 6-Digit PIN'}
        </Text>
        <Text style={styles.sub}>
          {step === 'set'
            ? 'Configure a 6-digit PIN to access your account quickly on return.'
            : 'Re-enter your 6-digit PIN to confirm secure access.'}
        </Text>

        <View style={styles.dotsWrap}>
          <PINDots value={step === 'set' ? pin : confirmPin} length={6} />
        </View>

        {loading ? (
          <ActivityIndicator size="small" color={T.navy} style={{ marginVertical: 8 }} />
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : null}
      </View>

      <View style={styles.bottom}>
        <View style={styles.biometricRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.bioLabel}>Enable biometric login</Text>
            <Text style={styles.bioSub}>Face ID / Fingerprint fast entry</Text>
          </View>
          <Switch value={biometric} onValueChange={setBiometric} trackColor={{ true: T.green }} />
        </View>

        <Keypad onKey={handleKey} />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: T.bg },
  topHeader: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: T.hairline },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  securityBadge: { backgroundColor: `${T.navy}12`, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  securityBadgeText: { color: T.navy, fontSize: 11, fontWeight: '800' },

  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 24 },
  title: { fontSize: 24, fontWeight: '900', color: T.text1, textAlign: 'center' },
  sub: { fontSize: 14, color: T.text2, textAlign: 'center', lineHeight: 20 },
  dotsWrap: { marginVertical: 24 },
  error: { color: T.danger, fontSize: 13, fontWeight: '600', textAlign: 'center' },

  bottom: { paddingHorizontal: 24, paddingBottom: 30, gap: 16 },
  biometricRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: T.card, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: T.hairline, ...T.shadowSoft },
  bioLabel: { fontSize: 14, fontWeight: '700', color: T.text1 },
  bioSub: { fontSize: 12, color: T.text3, marginTop: 2 },
});
