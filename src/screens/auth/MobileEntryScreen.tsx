import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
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

type Props = NativeStackScreenProps<RootStackParams, 'MobileEntry'>;

const HERO_SEAFOOD_IMG = require('../../../assets/banners/seafood_banner.jpg');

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

export const MobileEntryScreen: React.FC<Props> = ({ navigation, route }) => {
  const mode = route.params?.mode ?? 'login';
  const t = useT();
  const { apiBaseUrl, setRegisteredPhone } = useAppStore();

  const [phone, setPhone] = useState('');
  const [focused, setFocused] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const phoneInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  const isRegister = mode === 'register';
  const isValid = /^[6-9]\d{9}$/.test(phone);
  const canSubmit = isValid && acceptedTerms;

  const title = isRegister ? t('Register Account') : t('Sign In with OTP');
  const sub = isRegister
    ? t('Join farmers, coastal sellers & bulk buyers in under a minute.')
    : t('Enter your registered mobile number to receive a 6-digit OTP.');

  const handlePhoneChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 10);
    setPhone(digits);
    setError('');
  };

  const handleSendOTP = async () => {
    if (!canSubmit || loading) return;
    setLoading(true);
    setError('');
    setRegisteredPhone(phone);

    const targetUrl = getApiUrl('/api/v1/auth/otp/send', apiBaseUrl);
    console.log(`Sending OTP to: ${targetUrl}`);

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
        setLoading(false);
        navigation.navigate('OTP', { phone, mode, sentOtp: otpCode || undefined });
      } else {
        let fallbackMsg = 'Unable to send OTP. Please try again later.';
        if (response.status === 429) {
          fallbackMsg = 'Too many requests. Please wait a few minutes and try again.';
        } else if (response.status === 400 || response.status === 422) {
          fallbackMsg = 'This mobile number is invalid. Please check and try again.';
        }
        const apiErrorMsg = await getErrorMessage(response, fallbackMsg);
        setError(apiErrorMsg);
        setLoading(false);
      }
    } catch (err: any) {
      console.warn('Network error details:', err);
      setError(
        'Unable to connect to the server. Please check your internet connection and try again.'
      );
      setLoading(false);
    }
  };

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      <StatusBar barStyle="light-content" backgroundColor="#0A2758" />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, paddingBottom: effectiveBottomInset }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Immersive Photographic Curved Navy Hero */}
          <View style={styles.heroWrap}>
            <Image source={HERO_SEAFOOD_IMG} style={styles.heroBgImage} resizeMode="cover" />
            <LinearGradient
              colors={['rgba(10,39,88,0.84)', 'rgba(10,58,130,0.88)', 'rgba(10,29,55,0.95)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />

            <SafeAreaView edges={['top']} style={styles.heroSafe}>
              <View style={styles.heroNavRow}>
                <TouchableOpacity
                  onPress={() => navigation.goBack()}
                  style={styles.backGlassBtn}
                  activeOpacity={0.8}
                  disabled={loading}
                  accessibilityLabel="Back"
                >
                  <Icon name="chevronL" size={18} color="#FFFFFF" />
                </TouchableOpacity>

                <View style={styles.logoCapsule}>
                  <Logo width={118} />
                </View>

                <View style={{ width: 38 }} />
              </View>

              <View style={styles.heroCopyBlock}>
                <View style={styles.heroEyebrowPill}>
                  <View style={styles.heroPulseDot} />
                  <Text style={styles.heroEyebrowText}>
                    {t(isRegister ? 'FREE B2B TRADE ACCOUNT' : 'SECURE OTP SIGN IN')}
                  </Text>
                </View>
                <Text style={styles.heroTitle}>{title}</Text>
                <Text style={styles.heroSub}>{sub}</Text>
              </View>
            </SafeAreaView>
          </View>

          {/* 2. Elevated Floating Auth Card */}
          <View style={styles.cardOuter}>
            <View style={styles.formCard}>
              {/* 3-Step Visual Journey Bar (Register Mode) */}
              {isRegister && (
                <View style={styles.journeyBar}>
                  <View style={styles.journeyStep}>
                    <View style={[styles.journeyNum, styles.journeyNumActive]}>
                      <Text style={styles.journeyNumActiveText}>1</Text>
                    </View>
                    <Text style={[styles.journeyLabel, styles.journeyLabelActive]}>
                      {t('Mobile OTP')}
                    </Text>
                  </View>
                  <View style={styles.journeyConnector} />
                  <View style={styles.journeyStep}>
                    <View style={styles.journeyNum}>
                      <Text style={styles.journeyNumText}>2</Text>
                    </View>
                    <Text style={styles.journeyLabel}>{t('6-Digit PIN')}</Text>
                  </View>
                  <View style={styles.journeyConnector} />
                  <View style={styles.journeyStep}>
                    <View style={styles.journeyNum}>
                      <Text style={styles.journeyNumText}>3</Text>
                    </View>
                    <Text style={styles.journeyLabel}>{t('Profile')}</Text>
                  </View>
                </View>
              )}

              {/* Tactile Modern Mobile Number Input */}
              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>{t('MOBILE NUMBER')}</Text>
                  <View
                    style={[
                      styles.digitStatusPill,
                      isValid && styles.digitStatusPillValid,
                    ]}
                  >
                    <Text
                      style={[
                        styles.digitStatusText,
                        isValid && styles.digitStatusTextValid,
                      ]}
                    >
                      {isValid ? `✓ ${t('Valid')}` : `${phone.length}/10 ${t('digits')}`}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.phoneCapsule,
                    focused && styles.phoneCapsuleFocused,
                    isValid && !error && styles.phoneCapsuleValid,
                    Boolean(error) && styles.phoneCapsuleError,
                  ]}
                >
                  <TouchableOpacity
                    onPress={() => phoneInputRef.current?.focus()}
                    activeOpacity={1}
                    style={styles.countryPrefix}
                  >
                    <Text style={styles.countryFlag}>🇮🇳</Text>
                    <Text style={styles.countryCode}>+91</Text>
                  </TouchableOpacity>
                  <View style={styles.prefixDivider} />
                  <TextInput
                    ref={phoneInputRef}
                    value={phone}
                    onChangeText={handlePhoneChange}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={t('Enter 10-digit number')}
                    placeholderTextColor={T.text3}
                    keyboardType="number-pad"
                    inputMode="numeric"
                    showSoftInputOnFocus={true}
                    maxLength={10}
                    editable={!loading}
                    style={styles.phoneTextInput}
                    returnKeyType="done"
                    onSubmitEditing={handleSendOTP}
                  />
                  {phone.length > 0 && !loading && (
                    <TouchableOpacity
                      onPress={() => {
                        setPhone('');
                        setError('');
                        phoneInputRef.current?.focus();
                      }}
                      hitSlop={8}
                      style={styles.clearPhoneBtn}
                    >
                      <Icon name="x" size={14} color={T.text3} />
                    </TouchableOpacity>
                  )}
                </View>

                {phone.length > 0 && !isValid && !error && (
                  <Text style={styles.helperHint}>
                    {t('Enter a valid 10-digit Indian mobile number starting with 6–9.')}
                  </Text>
                )}
              </View>

              {/* Inline Alert Error Banner */}
              {Boolean(error) && (
                <View style={styles.errorBanner} accessibilityRole="alert">
                  <Icon name="alert" size={16} color={T.danger} />
                  <Text style={styles.errorBannerText}>{error}</Text>
                </View>
              )}

              {/* Terms Checkbox */}
              <TouchableOpacity
                onPress={() => setAcceptedTerms(!acceptedTerms)}
                style={styles.termsRow}
                activeOpacity={0.8}
                disabled={loading}
              >
                <View style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}>
                  {acceptedTerms && <Icon name="check" size={12} color="#FFFFFF" />}
                </View>
                <Text style={styles.termsText}>
                  {t('I agree to the')} <Text style={styles.termsLink}>{t('Terms of Service')}</Text> {t('and')}{' '}
                  <Text style={styles.termsLink}>{t('Privacy Policy')}</Text>
                </Text>
              </TouchableOpacity>

              {/* Primary Modern Gradient CTA Button */}
              <TouchableOpacity
                onPress={handleSendOTP}
                disabled={!canSubmit || loading}
                activeOpacity={0.88}
                style={[styles.ctaTouchable, !canSubmit && styles.ctaTouchableDisabled]}
              >
                <LinearGradient
                  colors={
                    canSubmit
                      ? ['#FFA000', '#E58E00']
                      : ['#E2E8F0', '#E2E8F0']
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.ctaGradient}
                >
                  {loading ? (
                    <View style={styles.ctaInner}>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.ctaText}>{t('Sending OTP...')}</Text>
                    </View>
                  ) : (
                    <View style={styles.ctaInner}>
                      <Text
                        style={[
                          styles.ctaText,
                          !canSubmit && styles.ctaTextDisabled,
                        ]}
                      >
                        {t(canSubmit ? 'Send Verification OTP' : 'Enter Mobile Number')}
                      </Text>
                      {canSubmit && <Icon name="chevronR" size={16} color="#FFFFFF" />}
                    </View>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              {/* Compact 2-Card Feature Highlights */}
              <View style={styles.highlightsRow}>
                <View style={styles.highlightTile}>
                  <View style={[styles.highlightIconBox, { backgroundColor: '#EFF6FF' }]}>
                    <Icon name="anchor" size={16} color={T.navy} />
                  </View>
                  <Text style={styles.highlightTitle}>{t('Sea & Aqua Trade')}</Text>
                  <Text style={styles.highlightDesc}>{t('Direct bids & bulk buyer orders')}</Text>
                </View>

                <View style={styles.highlightTile}>
                  <View style={[styles.highlightIconBox, { backgroundColor: '#FFFBEB' }]}>
                    <Icon name="shield" size={16} color="#D97706" />
                  </View>
                  <Text style={styles.highlightTitle}>{t('Fast OTP + PIN')}</Text>
                  <Text style={styles.highlightDesc}>{t('Simple, password-free sign in')}</Text>
                </View>
              </View>
            </View>

            {/* Footer Return Link */}
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.footerLinkBtn}
              disabled={loading}
              activeOpacity={0.75}
            >
              <Icon name="chevronL" size={14} color={T.navy} />
              <Text style={styles.footerLinkText}>
                {isRegister ? 'Already have an account? Back to Home' : 'Return to Home'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  scroll: { flexGrow: 1, paddingBottom: 28 },

  // 1. Immersive Photographic Curved Navy Hero
  heroWrap: {
    minHeight: 204,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0A2758',
  },
  heroBgImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  heroSafe: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 46,
    gap: 14,
  },
  heroNavRow: {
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
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  heroCopyBlock: { gap: 5, marginTop: 2 },
  heroEyebrowPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,160,0,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,160,0,0.48)',
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  heroPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFA000',
  },
  heroEyebrowText: {
    color: '#FDE68A',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  heroTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  heroSub: {
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.86)',
    lineHeight: 19,
  },

  // 2. Elevated Floating Card
  cardOuter: {
    paddingHorizontal: 16,
    marginTop: -28,
    gap: 14,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    gap: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 6,
  },

  // 3-Step Visual Journey Bar
  journeyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  journeyStep: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  journeyNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  journeyNumActive: { backgroundColor: T.navy },
  journeyNumText: { fontSize: 11, fontWeight: '800', color: T.text2 },
  journeyNumActiveText: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  journeyLabel: { fontSize: 11, fontWeight: '700', color: T.text3 },
  journeyLabelActive: { color: T.navy, fontWeight: '800' },
  journeyConnector: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#CBD5E1',
    marginHorizontal: 6,
  },

  // Tactile Phone Input
  fieldGroup: { gap: 8 },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: T.text2,
    letterSpacing: 0.6,
  },
  digitStatusPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  digitStatusPillValid: { backgroundColor: '#DCFCE7' },
  digitStatusText: { fontSize: 11, fontWeight: '800', color: T.text3 },
  digitStatusTextValid: { color: T.green },

  phoneCapsule: {
    height: 56,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  phoneCapsuleFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: T.navy,
  },
  phoneCapsuleValid: {
    borderColor: T.green,
    backgroundColor: '#FFFFFF',
  },
  phoneCapsuleError: {
    borderColor: T.danger,
    backgroundColor: '#FFF5F5',
  },
  countryPrefix: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: 10,
  },
  countryFlag: { fontSize: 18 },
  countryCode: { fontSize: 16, fontWeight: '800', color: T.text1 },
  prefixDivider: {
    width: 1.5,
    height: 24,
    backgroundColor: '#CBD5E1',
    marginRight: 12,
  },
  phoneTextInput: {
    flex: 1,
    fontSize: 18,
    fontWeight: '800',
    color: T.text1,
    letterSpacing: 1.2,
    paddingVertical: 0,
  },
  clearPhoneBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  helperHint: { fontSize: 11.5, color: T.text3, fontWeight: '600' },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 12,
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

  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    backgroundColor: T.navy,
    borderColor: T.navy,
  },
  termsText: { flex: 1, fontSize: 12, color: T.text2, lineHeight: 17 },
  termsLink: { color: T.navy, fontWeight: '800' },

  // Gradient CTA
  ctaTouchable: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#E58E00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 10,
    elevation: 4,
  },
  ctaTouchableDisabled: {
    shadowOpacity: 0,
    elevation: 0,
  },
  ctaGradient: {
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ctaText: { fontSize: 15.5, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.2 },
  ctaTextDisabled: { color: '#64748B' },

  // 2-Column Compact Highlights
  highlightsRow: { flexDirection: 'row', gap: 10, marginTop: 2 },
  highlightTile: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  highlightIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  highlightTitle: { fontSize: 12.5, fontWeight: '800', color: T.text1 },
  highlightDesc: { fontSize: 11, color: T.text2, lineHeight: 15 },

  // Footer Link
  footerLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
  },
  footerLinkText: { fontSize: 13, fontWeight: '800', color: T.navy },
});
