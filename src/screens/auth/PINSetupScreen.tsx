import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Switch,
  Platform,
  ActivityIndicator,
  TouchableOpacity,
  StatusBar,
  ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Logo } from '../../components/ui/Logo';
import { Icon } from '../../components/ui/Icon';
import { PINDots } from '../../components/ui/PINDots';
import { Keypad } from '../../components/ui/Keypad';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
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
  const t = useT();
  const [step, setStep] = useState<'set' | 'confirm'>('set');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [biometric, setBiometric] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const {
    role,
    token: storeToken,
    registeredPhone,
    apiBaseUrl,
    setToken,
    setLoggedIn,
    fetchUserProfile,
  } = useAppStore();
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
          setError(
            'PIN was saved, but your session could not be started. Please sign in with your PIN.'
          );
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
          navigation.replace('BusinessProfile', {
            token: sessionToken,
            phone: phoneFromParams,
          });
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

  const handleHeaderBack = () => {
    if (loading) return;
    if (step === 'confirm') {
      setStep('set');
      setConfirmPin('');
      setError('');
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.reset({ index: 0, routes: [{ name: 'PublicLanding' }] });
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />

      {/* 1. Curved Royal Marine Navy Hero Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <SafeAreaView edges={['top']} style={styles.heroSafe}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={handleHeaderBack}
              disabled={loading}
              style={styles.backGlassBtn}
              activeOpacity={0.8}
              accessibilityLabel="Back"
            >
              <Icon name="chevronL" size={18} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.logoCapsule}>
              <Logo width={108} />
            </View>

            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>{t('Step 3 / 3')}</Text>
            </View>
          </View>

          <View style={styles.heroCopy}>
            <Text style={styles.heroEyebrow}>{t('ACCOUNT SECURITY')}</Text>
            <Text style={styles.heroTitle}>
              {t(step === 'set' ? 'Create 6-Digit PIN' : 'Confirm Your PIN')}
            </Text>
            <Text style={styles.heroSub}>
              {step === 'set'
                ? t('Use this PIN to sign in quickly and securely every time.')
                : t('Re-enter the same 6 digits to lock in your security PIN.')}
            </Text>
          </View>

          {/* 3-Step Onboarding Progress Bar */}
          <View style={styles.journeyBar}>
            <View style={styles.journeyStep}>
              <View style={[styles.journeyCircle, styles.journeyCircleDone]}>
                <Icon name="check" size={11} color="#FFFFFF" />
              </View>
              <Text style={styles.journeyLabelDone}>{t('Mobile')}</Text>
            </View>

            <View style={[styles.journeyLine, styles.journeyLineDone]} />

            <View style={styles.journeyStep}>
              <View style={[styles.journeyCircle, styles.journeyCircleDone]}>
                <Icon name="check" size={11} color="#FFFFFF" />
              </View>
              <Text style={styles.journeyLabelDone}>{t('Verify OTP')}</Text>
            </View>

            <View style={[styles.journeyLine, styles.journeyLineDone]} />

            <View style={styles.journeyStep}>
              <View style={[styles.journeyCircle, styles.journeyCircleActive]}>
                <Text style={styles.journeyNumActive}>3</Text>
              </View>
              <Text style={styles.journeyLabelActive}>{t('Set PIN')}</Text>
            </View>
          </View>
        </SafeAreaView>
      </LinearGradient>

      {/* 2. Body + Tactile Keypad */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.body}>
          {/* PIN Display Card */}
          <View style={styles.pinCard}>
            {/* Create / Confirm Mini Pill Tabs */}
            <View style={styles.subStepRow}>
              <View
                style={[
                  styles.subStepPill,
                  step === 'set' ? styles.subStepPillActive : styles.subStepPillDone,
                ]}
              >
                {step === 'confirm' ? (
                  <Icon name="check" size={11} color={T.green} />
                ) : null}
                <Text
                  style={[
                    styles.subStepText,
                    step === 'set' ? styles.subStepTextActive : styles.subStepTextDone,
                  ]}
                >
                  {t('1. Create PIN')}
                </Text>
              </View>

              <Icon name="chevronR" size={14} color="#CBD5E1" />

              <View
                style={[
                  styles.subStepPill,
                  step === 'confirm' && styles.subStepPillActive,
                ]}
              >
                <Text
                  style={[
                    styles.subStepText,
                    step === 'confirm' && styles.subStepTextActive,
                  ]}
                >
                  {t('2. Confirm PIN')}
                </Text>
              </View>
            </View>

            <View style={styles.dotsWrap}>
              <PINDots value={current} length={6} error={Boolean(error)} />
            </View>

            {loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={T.navy} />
                <Text style={styles.loadingText}>{t('Securing your account…')}</Text>
              </View>
            ) : error ? (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Icon name="alert" size={15} color={T.danger} />
                <Text style={styles.errorBannerText}>{error}</Text>
              </View>
            ) : (
              <Text style={styles.hintText}>
                {current.length} / 6 {t('digits entered')}
              </Text>
            )}
          </View>

          {/* Biometric Preference Card */}
          <View style={styles.biometricRow}>
            <View style={styles.bioIconWrap}>
              <Icon name="shield" size={16} color={T.navy} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bioLabel}>{t('Quick biometric sign-in')}</Text>
              <Text style={styles.bioSub}>{t('Use Fingerprint or Face ID next time')}</Text>
            </View>
            <Switch
              value={biometric}
              onValueChange={setBiometric}
              trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
              thumbColor={biometric ? T.green : '#FFFFFF'}
            />
          </View>

          {/* Numeric Keypad */}
          <SafeAreaView edges={['bottom']} style={styles.keypadWrap}>
            <Keypad onKey={handleKey} disabled={loading} />
          </SafeAreaView>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  scrollContent: { flexGrow: 1, paddingBottom: 16 },

  heroCrest: {
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
    paddingBottom: 32,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 6,
  },
  heroSafe: {
    paddingHorizontal: 18,
    paddingTop: 8,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backGlassBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCapsule: {
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 2,
  },
  stepPill: {
    backgroundColor: T.amber,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stepPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },

  heroCopy: { gap: 3 },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FCD34D',
    letterSpacing: 1,
  },
  heroTitle: {
    fontSize: 23,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.84)',
    lineHeight: 17.5,
  },

  journeyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  journeyStep: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  journeyCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  journeyCircleDone: { backgroundColor: '#16A34A' },
  journeyCircleActive: { backgroundColor: '#FFFFFF' },
  journeyNumActive: { fontSize: 10.5, fontWeight: '900', color: T.navy },
  journeyLabelDone: { fontSize: 11, fontWeight: '800', color: '#DCFCE7' },
  journeyLabelActive: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  journeyLine: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginHorizontal: 6,
    borderRadius: 1,
  },
  journeyLineDone: { backgroundColor: '#86EFAC' },

  body: {
    paddingHorizontal: 16,
    marginTop: -18,
    gap: 12,
  },
  pinCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
    alignItems: 'center',
    gap: 14,
  },
  subStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subStepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  subStepPillActive: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  subStepPillDone: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  subStepText: { fontSize: 11.5, fontWeight: '700', color: T.text3 },
  subStepTextActive: { color: T.navy, fontWeight: '800' },
  subStepTextDone: { color: T.green, fontWeight: '800' },

  dotsWrap: { paddingVertical: 4 },
  hintText: { fontSize: 12, fontWeight: '700', color: T.text3 },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  loadingText: { fontSize: 13, fontWeight: '700', color: T.navy },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 11,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    width: '100%',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: T.danger,
    lineHeight: 17,
  },

  biometricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bioIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bioLabel: { fontSize: 13.5, fontWeight: '800', color: T.text1 },
  bioSub: { fontSize: 11.5, color: T.text3, marginTop: 1 },

  keypadWrap: {
    paddingTop: 2,
  },
});
