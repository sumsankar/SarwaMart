import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ScrollView,
  KeyboardAvoidingView,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Logo } from '../../components/ui/Logo';
import { Icon } from '../../components/ui/Icon';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';

type Props = NativeStackScreenProps<RootStackParams, 'OTP'>;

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

const getErrorMessage = async (response: Response, defaultMsg: string): Promise<string> => {
  try {
    const text = await response.text();
    if (!text) return defaultMsg;

    try {
      const json = JSON.parse(text);
      if (json.detail) return json.detail;
      if (json.message) return json.message;
      if (json.error) return json.error;

      if (json.errors && typeof json.errors === 'object') {
        const firstKey = Object.keys(json.errors)[0];
        if (firstKey) {
          const keyErrors = json.errors[firstKey];
          if (Array.isArray(keyErrors) && keyErrors.length > 0) {
            return keyErrors[0];
          } else if (typeof keyErrors === 'string') {
            return keyErrors;
          }
        }
      }
      if (json.title) return json.title;
    } catch {
      const trimmed = text.trim();
      if (trimmed.length > 0 && trimmed.length < 150) {
        return trimmed;
      }
    }
  } catch (e) {
    console.warn('Could not extract error response:', e);
  }
  return defaultMsg;
};

const formatPhoneDisplay = (raw: string) => {
  const digits = (raw || '').replace(/\D/g, '').slice(-10);
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return raw || '***** *****';
};

export const OTPScreen: React.FC<Props> = ({ navigation, route }) => {
  const { phone, mode } = route.params ?? { phone: '', mode: 'login' };
  const t = useT();
  const { apiBaseUrl, setToken, setRegisteredPhone } = useAppStore();

  const [otp, setOtp] = useState('');
  const [focusedIdx, setFocusedIdx] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [resendTimer, setResendTimer] = useState(30);
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  const inputs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer(prev => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleChange = (val: string, idx: number) => {
    const digitsOnly = val.replace(/\D/g, '');
    setError('');
    setInfoMsg('');

    // Handle full paste (e.g. SMS auto-fill)
    if (digitsOnly.length > 1) {
      const pasted = digitsOnly.slice(0, 6);
      setOtp(pasted);
      const nextFocus = Math.min(pasted.length, 5);
      inputs.current[nextFocus]?.focus();
      return;
    }

    const v = digitsOnly.slice(0, 1);
    const arr = Array.from({ length: 6 }, (_, i) => otp[i] || '');
    arr[idx] = v;
    const next = arr.join('').slice(0, 6);
    setOtp(next);

    if (v && idx < 5) {
      inputs.current[idx + 1]?.focus();
    } else if (!v && idx > 0) {
      inputs.current[idx - 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, idx: number) => {
    if (key === 'Backspace' && !otp[idx] && idx > 0) {
      const arr = Array.from({ length: 6 }, (_, i) => otp[i] || '');
      arr[idx - 1] = '';
      setOtp(arr.join(''));
      inputs.current[idx - 1]?.focus();
    }
  };

  const handleVerify = async () => {
    if (otp.length < 6) {
      setError('Please enter the complete 6-digit OTP.');
      return;
    }

    setLoading(true);
    setError('');
    setInfoMsg('');

    const targetUrl = getApiUrl('/api/v1/auth/otp/verify', apiBaseUrl);

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: phone,
          phoneNumber: phone,
          mobileNumber: phone,
          otp: otp,
          code: otp,
        }),
      });

      if (response.ok) {
        let otpToken = '';
        let sessionAccessToken = '';
        let sessionRefreshToken = '';
        try {
          const text = await response.text();
          if (text) {
            try {
              const json = JSON.parse(text);
              otpToken = json.otpToken || json.data?.otpToken || '';
              sessionAccessToken =
                json.accessToken ||
                json.access_token ||
                json.jwt ||
                json.jwtToken ||
                json.authToken ||
                json.auth_token ||
                json.data?.accessToken ||
                json.data?.access_token ||
                json.data?.jwt ||
                json.result?.accessToken ||
                json.result?.access_token ||
                '';
              sessionRefreshToken =
                json.refreshToken ||
                json.refresh_token ||
                json.data?.refreshToken ||
                json.result?.refreshToken ||
                '';
              if (!sessionAccessToken && !otpToken) {
                otpToken =
                  json.token ||
                  json.value ||
                  json.data?.token ||
                  json.result?.token ||
                  '';
              }
            } catch {
              const trimmed = text.trim();
              if (trimmed.length > 15) {
                otpToken = trimmed;
              }
            }
          }
        } catch (e) {
          console.warn('Could not parse verify OTP response body:', e);
        }

        if (!sessionAccessToken && !otpToken) {
          const authHeader =
            response.headers.get('Authorization') ||
            response.headers.get('authorization') ||
            response.headers.get('x-auth-token');
          if (authHeader) {
            otpToken = authHeader.replace(/^Bearer\s+/i, '');
          }
        }

        const nextToken = sessionAccessToken || otpToken;

        // Only persist a full session accessToken in appStore; never overwrite it with a temporary otpToken
        if (sessionAccessToken) {
          setToken(sessionAccessToken);
          if (sessionRefreshToken) {
            await AsyncStorage.setItem('sm_refresh_token', sessionRefreshToken);
          }
        }
        if (phone) {
          setRegisteredPhone(phone);
        }

        setLoading(false);
        navigation.replace('PINSetup', { token: nextToken, mode, phone });
      } else {
        let fallbackMsg = 'Verification failed. Please try again later.';
        if (response.status === 400 || response.status === 422) {
          fallbackMsg = 'The OTP code you entered is incorrect. Please check and try again.';
        } else if (response.status === 429) {
          fallbackMsg = 'Too many attempts. Please try again in a few minutes.';
        }
        const apiErrorMsg = await getErrorMessage(response, fallbackMsg);
        setError(apiErrorMsg);
        setLoading(false);
      }
    } catch (err: any) {
      console.warn('Verification error details:', err);
      setError('Unable to connect to the server. Please check your internet connection and try again.');
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (loading || resending) return;
    setResending(true);
    setError('');
    setInfoMsg('');
    setOtp('');

    const targetUrl = getApiUrl('/api/v1/auth/otp/send', apiBaseUrl);

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phone: phone,
          phoneNumber: phone,
          mobileNumber: phone,
        }),
      });
      setResending(false);
      if (response.ok) {
        let otpCode = '';
        try {
          const text = await response.text();
          if (text) {
            try {
              const json = JSON.parse(text);
              otpCode =
                json.devOtp ||
                json.DevOtp ||
                json.otp ||
                json.code ||
                json.value ||
                (json.data &&
                  (json.data.otp ||
                    json.data.code ||
                    json.data.devOtp ||
                    json.data.DevOtp)) ||
                '';
            } catch {
              const trimmed = text.trim();
              if (/^\d{4,6}$/.test(trimmed)) {
                otpCode = trimmed;
              }
            }
          }
        } catch (e) {
          console.warn('Could not extract OTP code from response:', e);
        }

        if (otpCode) {
          navigation.setParams({ sentOtp: otpCode });
        }

        setResendTimer(30);
        setInfoMsg('A fresh 6-digit OTP has been sent to your mobile number.');
        inputs.current[0]?.focus();
      } else {
        const apiErrorMsg = await getErrorMessage(
          response,
          'Unable to resend OTP. Please try again later.'
        );
        setError(apiErrorMsg);
      }
    } catch {
      setResending(false);
      setError('Unable to connect. Please check your internet connection and try again.');
    }
  };

  const isComplete = otp.length === 6;

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />

      <KeyboardAvoidingView
        style={{ flex: 1, paddingBottom: effectiveBottomInset }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Curved Royal Marine Navy Hero Crest */}
          <LinearGradient
            colors={['#0A3A82', '#104698', '#0A2758']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCrest}
          >
            <SafeAreaView edges={['top']} style={styles.heroSafe}>
              {/* Header Bar */}
              <View style={styles.headerRow}>
                <TouchableOpacity
                  onPress={() => navigation.goBack()}
                  disabled={loading}
                  style={styles.backGlassBtn}
                  activeOpacity={0.8}
                  accessibilityLabel="Go back"
                >
                  <Icon name="chevronL" size={18} color="#FFFFFF" />
                </TouchableOpacity>

                <View style={styles.logoCapsule}>
                  <Logo width={110} />
                </View>

                <View style={styles.stepPill}>
                  <Text style={styles.stepPillText}>{t('Step 2 / 3')}</Text>
                </View>
              </View>

              {/* Headline */}
              <View style={styles.heroCopy}>
                <Text style={styles.heroEyebrow}>{t('MOBILE VERIFICATION')}</Text>
                <Text style={styles.heroTitle}>{t('Enter 6-Digit OTP')}</Text>
                <Text style={styles.heroSub}>
                  {t('We sent a verification code to your mobile number.')}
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
                  <View style={[styles.journeyCircle, styles.journeyCircleActive]}>
                    <Text style={styles.journeyNumActive}>2</Text>
                  </View>
                  <Text style={styles.journeyLabelActive}>{t('Verify OTP')}</Text>
                </View>

                <View style={styles.journeyLine} />

                <View style={styles.journeyStep}>
                  <View style={styles.journeyCircle}>
                    <Text style={styles.journeyNum}>3</Text>
                  </View>
                  <Text style={styles.journeyLabel}>{t('Set PIN')}</Text>
                </View>
              </View>
            </SafeAreaView>
          </LinearGradient>

          {/* 2. Floating Verification Card */}
          <View style={styles.body}>
            <View style={styles.card}>
              {/* Phone Target Capsule + Change Link */}
              <View style={styles.phoneBadgeRow}>
                <View style={styles.phoneBadgeLeft}>
                  <View style={styles.phoneIconWrap}>
                    <Icon name="msgCircle" size={16} color={T.navy} />
                  </View>
                  <View>
                    <Text style={styles.phoneSentLabel}>{t('OTP SENT VIA SMS')}</Text>
                    <Text style={styles.phoneNumberText}>
                      +91 {formatPhoneDisplay(phone)}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => navigation.goBack()}
                  disabled={loading}
                  style={styles.changePill}
                  activeOpacity={0.8}
                >
                  <Text style={styles.changePillText}>{t('Change')}</Text>
                </TouchableOpacity>
              </View>

              {/* Dev / Testing OTP Helper Pill (only when backend returns devOtp) */}
              {route.params?.sentOtp ? (
                <TouchableOpacity
                  onPress={() => {
                    const code = String(route.params?.sentOtp || '').replace(/\D/g, '').slice(0, 6);
                    setOtp(code);
                    setError('');
                  }}
                  style={styles.devOtpBanner}
                  activeOpacity={0.8}
                >
                  <Icon name="info" size={14} color="#B45309" />
                  <Text style={styles.devOtpText}>
                    Test OTP: <Text style={styles.devOtpCode}>{route.params.sentOtp}</Text>
                    {'  ·  '}Tap to fill
                  </Text>
                </TouchableOpacity>
              ) : null}

              {/* 6-Digit OTP Input Boxes */}
              <View style={styles.otpHeaderRow}>
                <Text style={styles.otpLabel}>{t('VERIFICATION CODE')}</Text>
                <Text style={styles.otpCounter}>{otp.length} / 6 {t('digits')}</Text>
              </View>

              <View style={styles.boxesRow}>
                {Array.from({ length: 6 }).map((_, i) => {
                  const digit = otp[i] || '';
                  const isFocused = focusedIdx === i;
                  return (
                    <TextInput
                      key={i}
                      ref={r => {
                        inputs.current[i] = r;
                      }}
                      value={digit}
                      onChangeText={v => handleChange(v, i)}
                      onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, i)}
                      onFocus={() => setFocusedIdx(i)}
                      maxLength={6}
                      keyboardType="number-pad"
                      inputMode="numeric"
                      showSoftInputOnFocus
                      textContentType="oneTimeCode"
                      autoComplete="sms-otp"
                      style={[
                        styles.box,
                        isFocused && styles.boxFocused,
                        Boolean(digit) && styles.boxFilled,
                        Boolean(error) && styles.boxError,
                      ]}
                      autoFocus={i === 0}
                      editable={!loading}
                      selectionColor={T.navy}
                    />
                  );
                })}
              </View>

              {/* Success Notice Banner */}
              {infoMsg ? (
                <View style={styles.infoBanner}>
                  <Icon name="checkCircle" size={15} color={T.green} />
                  <Text style={styles.infoBannerText}>{infoMsg}</Text>
                </View>
              ) : null}

              {/* Error Banner */}
              {error ? (
                <View style={styles.errorBanner} accessibilityRole="alert">
                  <Icon name="alert" size={15} color={T.danger} />
                  <Text style={styles.errorBannerText}>{error}</Text>
                </View>
              ) : null}

              {/* Verify CTA */}
              <TouchableOpacity
                onPress={handleVerify}
                disabled={!isComplete || loading}
                activeOpacity={0.88}
                style={[styles.ctaWrap, (!isComplete || loading) && styles.ctaDisabled]}
              >
                <LinearGradient
                  colors={
                    isComplete && !loading
                      ? ['#FFA000', '#E58E00']
                      : ['#CBD5E1', '#94A3B8']
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.ctaGradient}
                >
                  {loading ? (
                    <>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.ctaText}>{t('Verifying OTP…')}</Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.ctaText}>{t('Verify & Continue →')}</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              {/* Resend Row */}
              <View style={styles.resendRow}>
                <Text style={styles.resendPrompt}>{t("Didn't receive the code?")}</Text>
                {resendTimer > 0 ? (
                  <View style={styles.timerPill}>
                    <Icon name="clock" size={12} color={T.text3} />
                    <Text style={styles.timerText}>{t('Resend in')} {resendTimer}s</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={handleResend}
                    disabled={loading || resending}
                    style={styles.resendBtn}
                    activeOpacity={0.75}
                  >
                    {resending ? (
                      <ActivityIndicator size="small" color={T.navy} />
                    ) : (
                      <Text style={styles.resendBtnText}>{t('Resend OTP')}</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Footer Home Shortcut */}
            <TouchableOpacity
              onPress={() =>
                navigation.reset({ index: 0, routes: [{ name: 'PublicLanding' }] })
              }
              style={styles.homePill}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Icon name="home" size={14} color={T.navy} />
              <Text style={styles.homePillText}>Back to Live Marketplace</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  scrollContent: { flexGrow: 1, paddingBottom: 32 },

  heroCrest: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingBottom: 40,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
  },
  heroSafe: {
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backGlassBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCapsule: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 2,
  },
  stepPill: {
    backgroundColor: T.amber,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  stepPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.2,
  },

  heroCopy: { gap: 4, paddingTop: 2 },
  heroEyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FCD34D',
    letterSpacing: 1,
  },
  heroTitle: {
    fontSize: 25,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 19,
  },

  journeyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  journeyStep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  journeyCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  journeyCircleDone: {
    backgroundColor: '#16A34A',
  },
  journeyCircleActive: {
    backgroundColor: '#FFFFFF',
  },
  journeyNum: { fontSize: 11, fontWeight: '900', color: 'rgba(255,255,255,0.85)' },
  journeyNumActive: { fontSize: 11, fontWeight: '900', color: T.navy },
  journeyLabel: { fontSize: 11.5, fontWeight: '700', color: 'rgba(255,255,255,0.72)' },
  journeyLabelDone: { fontSize: 11.5, fontWeight: '800', color: '#DCFCE7' },
  journeyLabelActive: { fontSize: 11.5, fontWeight: '900', color: '#FFFFFF' },
  journeyLine: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
    marginHorizontal: 8,
    borderRadius: 1,
  },
  journeyLineDone: {
    backgroundColor: '#86EFAC',
  },

  body: {
    paddingHorizontal: 16,
    marginTop: -22,
    gap: 14,
    alignItems: 'center',
  },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
    gap: 14,
  },

  phoneBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  phoneBadgeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  phoneIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneSentLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: T.text3,
    letterSpacing: 0.6,
  },
  phoneNumberText: {
    fontSize: 16,
    fontWeight: '900',
    color: T.text1,
    letterSpacing: 0.3,
    marginTop: 1,
  },
  changePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  changePillText: {
    fontSize: 12,
    fontWeight: '800',
    color: T.navy,
  },

  devOtpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  devOtpText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#92400E',
  },
  devOtpCode: {
    fontWeight: '900',
    letterSpacing: 1,
    color: '#78350F',
  },

  otpHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: -4,
  },
  otpLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: T.text2,
    letterSpacing: 0.7,
  },
  otpCounter: {
    fontSize: 11.5,
    fontWeight: '700',
    color: T.navy,
  },

  boxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  box: {
    flex: 1,
    height: 54,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '900',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    color: T.text1,
    paddingVertical: 0,
  },
  boxFocused: {
    borderColor: T.amber,
    borderWidth: 2,
    backgroundColor: '#FFFBEB',
  },
  boxFilled: {
    borderColor: T.navy,
    backgroundColor: '#EFF6FF',
    color: T.navy,
  },
  boxError: {
    borderColor: T.danger,
    backgroundColor: '#FEF2F2',
  },

  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: T.green,
    lineHeight: 17,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: T.danger,
    lineHeight: 17,
  },

  ctaWrap: {
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#E58E00',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
    marginTop: 2,
  },
  ctaDisabled: {
    shadowOpacity: 0,
    elevation: 0,
  },
  ctaGradient: {
    height: 54,
    borderRadius: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },

  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  resendPrompt: {
    fontSize: 13,
    fontWeight: '600',
    color: T.text2,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  timerText: {
    fontSize: 12,
    fontWeight: '700',
    color: T.text3,
  },
  resendBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  resendBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B45309',
  },

  homePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  homePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: T.navy,
  },
});
