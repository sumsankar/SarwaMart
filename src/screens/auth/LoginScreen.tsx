import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Icon } from '../../components/ui/Icon';
import { PINDots } from '../../components/ui/PINDots';
import { Keypad } from '../../components/ui/Keypad';
import { Avatar } from '../../components/ui/Avatar';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';

type Props = NativeStackScreenProps<RootStackParams, 'Login'>;

export const LoginScreen: React.FC<Props> = ({ navigation }) => {
  const t = useT();
  const [step, setStep] = useState<'phone' | 'pin'>('phone');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [focused, setFocused] = useState(false);
  const { role, setRole, setLoggedIn } = useAppStore();
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  const isPhoneValid = /^[6-9]\d{9}$/.test(phone);

  const handleKey = (k: string) => {
    if (k === '⌫') {
      setPin(p => p.slice(0, -1));
    } else if (pin.length < 4) {
      const next = pin + k;
      setPin(next);
      if (next.length === 4) {
        setTimeout(() => {
          setLoggedIn(true);
          navigation.replace(role === 'buyer' ? 'BuyerTabs' : 'SellerTabs');
        }, 300);
      }
    }
  };

  const goToOtp = () => {
    navigation.navigate('MobileEntry', { mode: 'login' });
  };

  if (step === 'pin') {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />
        <LinearGradient
          colors={['#0A3A82', '#104698', '#0A2758']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCrest}
        >
          <SafeAreaView edges={['top']} style={styles.heroSafe}>
            <View style={styles.headerRow}>
              <TouchableOpacity
                onPress={() => {
                  setStep('phone');
                  setPin('');
                }}
                style={styles.backGlassBtn}
                activeOpacity={0.8}
              >
                <Icon name="chevronL" size={18} color="#FFFFFF" />
              </TouchableOpacity>
              <View style={{ width: 36 }} />
            </View>

            <View style={styles.pinHeroCenter}>
              <Avatar name="User" size={64} bg={role === 'buyer' ? T.amber : T.green} />
              <Text style={styles.heroTitle}>{t('Welcome Back')}</Text>
              <Text style={styles.heroSub}>
                +91 {phone.replace(/(\d{5})(\d{5})/, '$1 $2')}
              </Text>
              <View style={styles.roleHeroPill}>
                <Icon
                  name={role === 'buyer' ? 'cart' : 'store'}
                  size={12}
                  color="#FEF3C7"
                />
                <Text style={styles.roleHeroPillText}>
                  {t(role === 'buyer' ? 'Buyer Account' : 'Seller Account')}
                </Text>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View style={styles.pinBody}>
          <View style={styles.pinCard}>
            <Text style={styles.pinPrompt}>{t('ENTER SECURITY PIN')}</Text>
            <PINDots value={pin} length={4} />
            <Text style={styles.biometric}>{t('Face ID / Fingerprint ready')}</Text>
          </View>

          <SafeAreaView edges={['bottom']} style={styles.keypadWrap}>
            <Keypad onKey={handleKey} />
            <TouchableOpacity
              onPress={() => navigation.navigate('MobileEntry', { mode: 'login' })}
              style={styles.forgotBtn}
              activeOpacity={0.75}
            >
              <Text style={styles.forgot}>{t('Forgot PIN? Login with OTP')}</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      </View>
    );
  }

  return (
      <View style={styles.container} onLayout={onContainerLayout}>
        <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, paddingBottom: effectiveBottomInset }}
        >
          <ScrollView
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Curved Royal Marine Navy Hero Crest */}
            <LinearGradient
              colors={['#0A3A82', '#104698', '#0A2758']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroCrest}
            >
              <SafeAreaView edges={['top']} style={styles.heroSafe}>
                <View style={styles.headerRow}>
                  <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backGlassBtn}
                    activeOpacity={0.8}
                  >
                    <Icon name="chevronL" size={18} color="#FFFFFF" />
                  </TouchableOpacity>
                  <View style={{ width: 36 }} />
                </View>

                <View style={styles.heroCopy}>
                  <Text style={styles.heroEyebrow}>{t('SARWAMART TRADE DESK')}</Text>
                  <Text style={styles.heroTitle}>{t('Welcome Back')}</Text>
                  <Text style={styles.heroSub}>
                    {t('Sign in with your registered mobile number to manage listings and orders.')}
                  </Text>
                </View>
              </SafeAreaView>
            </LinearGradient>

            {/* Floating Login Card */}
            <View style={styles.body}>
              <View style={styles.card}>
                <Text style={styles.sectionLabel}>{t('I AM SIGNING IN AS')}</Text>
                <View style={styles.roleRow}>
                  {(
                    [
                      {
                        key: 'seller' as const,
                        icon: 'store',
                        label: 'Seller',
                        desc: 'List & sell catch',
                        colors: ['#0A3A82', '#144FA4'] as [string, string],
                      },
                      {
                        key: 'buyer' as const,
                        icon: 'cart',
                        label: 'Buyer',
                        desc: 'Bid & buy fresh',
                        colors: ['#FFA000', '#E58E00'] as [string, string],
                      },
                    ]
                  ).map(opt => {
                    const selected = role === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        onPress={() => setRole(opt.key)}
                        activeOpacity={0.88}
                        style={[
                          styles.roleCardWrap,
                          selected && styles.roleCardWrapSelected,
                        ]}
                      >
                        {selected ? (
                          <LinearGradient
                            colors={opt.colors}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={styles.roleCardInner}
                          >
                            <View style={styles.roleCardTop}>
                              <View style={styles.roleIconActive}>
                                <Icon name={opt.icon} size={18} color="#FFFFFF" />
                              </View>
                              <View style={styles.radioCheckActive}>
                                <Icon name="check" size={11} color={opt.colors[0]} />
                              </View>
                            </View>
                            <Text style={styles.roleLabelActive}>{t(opt.label)}</Text>
                            <Text style={styles.roleDescActive}>{t(opt.desc)}</Text>
                          </LinearGradient>
                        ) : (
                          <View style={styles.roleCardInner}>
                            <View style={styles.roleCardTop}>
                              <View style={styles.roleIconIdle}>
                                <Icon name={opt.icon} size={18} color={T.navy} />
                              </View>
                              <View style={styles.radioIdle} />
                            </View>
                            <Text style={styles.roleLabelIdle}>{t(opt.label)}</Text>
                            <Text style={styles.roleDescIdle}>{t(opt.desc)}</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Tactile +91 Phone Capsule */}
                <View style={styles.phoneSection}>
                  <View style={styles.phoneHeaderRow}>
                    <Text style={styles.sectionLabel}>{t('MOBILE NUMBER')}</Text>
                    {isPhoneValid ? (
                      <Text style={styles.validBadge}>✓ {t('Valid')}</Text>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.phoneCapsule,
                      focused && styles.phoneCapsuleFocused,
                      isPhoneValid && styles.phoneCapsuleValid,
                    ]}
                  >
                    <View style={styles.countryPill}>
                      <Text style={styles.countryText}>🇮🇳 +91</Text>
                    </View>
                    <TextInput
                      value={phone}
                      onChangeText={v => setPhone(v.replace(/\D/g, '').slice(0, 10))}
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                      placeholder={t('Enter 10-digit mobile')}
                      placeholderTextColor="#94A3B8"
                      keyboardType="number-pad"
                      inputMode="numeric"
                      showSoftInputOnFocus
                      maxLength={10}
                      style={styles.phoneInputField}
                      selectionColor={T.navy}
                    />
                    {phone.length > 0 ? (
                      <TouchableOpacity
                        onPress={() => setPhone('')}
                        style={styles.clearBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Icon name="x" size={13} color={T.text3} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>

                {/* Primary CTA */}
                <TouchableOpacity
                  onPress={isPhoneValid ? () => setStep('pin') : undefined}
                  disabled={!isPhoneValid}
                  activeOpacity={0.88}
                  style={[styles.ctaWrap, !isPhoneValid && styles.ctaDisabled]}
                >
                  <LinearGradient
                    colors={
                      isPhoneValid ? ['#FFA000', '#E58E00'] : ['#CBD5E1', '#94A3B8']
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.ctaGradient}
                  >
                    <Text style={styles.ctaText}>
                      {t(role === 'buyer' ? 'Continue as Buyer →' : 'Continue as Seller →')}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={goToOtp}
                  style={styles.otpLinkBtn}
                  activeOpacity={0.75}
                >
                  <Text style={styles.otpLinkText}>{t('Sign in with OTP instead')}</Text>
                </TouchableOpacity>
              </View>

              {/* Register Link Footer */}
              <TouchableOpacity
                onPress={() => navigation.navigate('MobileEntry', { mode: 'register' })}
                style={styles.registerFooter}
                activeOpacity={0.8}
              >
                <Text style={styles.registerFooterText}>
                  {t('New to SarwaMart?')}{' '}
                  <Text style={styles.registerFooterLink}>{t('Register Free →')}</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
      );
};

      const styles = StyleSheet.create({
        container: {flex: 1, backgroundColor: '#F1F5F9' },
      scroll: {flexGrow: 1, paddingBottom: 32 },

      heroCrest: {
        borderBottomLeftRadius: 28,
      borderBottomRightRadius: 28,
      paddingBottom: 38,
      shadowColor: '#0A1D37',
      shadowOffset: {width: 0, height: 8 },
      shadowOpacity: 0.18,
      shadowRadius: 16,
      elevation: 6,
  },
      heroSafe: {paddingHorizontal: 18, paddingTop: 10, gap: 16 },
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
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 5,
  },
      heroCopy: {gap: 4 },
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

      body: {
        paddingHorizontal: 16,
      marginTop: -22,
      gap: 14,
  },
      card: {
        backgroundColor: '#FFFFFF',
      borderRadius: 22,
      padding: 18,
      borderWidth: 1,
      borderColor: '#E2E8F0',
      shadowColor: '#0A1D37',
      shadowOffset: {width: 0, height: 8 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
      elevation: 4,
      gap: 14,
  },
      sectionLabel: {
        fontSize: 11,
      fontWeight: '800',
      color: T.text2,
      letterSpacing: 0.7,
  },

      roleRow: {flexDirection: 'row', gap: 10 },
      roleCardWrap: {
        flex: 1,
      borderRadius: 16,
      borderWidth: 1.5,
      borderColor: '#E2E8F0',
      backgroundColor: '#F8FAFC',
      overflow: 'hidden',
  },
      roleCardWrapSelected: {
        borderColor: 'transparent',
      shadowColor: '#0A3A82',
      shadowOffset: {width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 3,
  },
      roleCardInner: {padding: 14, gap: 6 },
      roleCardTop: {
        flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
  },
      roleIconIdle: {
        width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: '#EFF6FF',
      alignItems: 'center',
      justifyContent: 'center',
  },
      roleIconActive: {
        width: 36,
      height: 36,
      borderRadius: 11,
      backgroundColor: 'rgba(255,255,255,0.22)',
      alignItems: 'center',
      justifyContent: 'center',
  },
      radioIdle: {
        width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: '#CBD5E1',
  },
      radioCheckActive: {
        width: 20,
      height: 20,
      borderRadius: 10,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
  },
      roleLabelIdle: {fontSize: 15, fontWeight: '800', color: T.text1 },
      roleLabelActive: {fontSize: 15, fontWeight: '900', color: '#FFFFFF' },
      roleDescIdle: {fontSize: 11.5, color: T.text3, fontWeight: '500' },
      roleDescActive: {fontSize: 11.5, color: 'rgba(255,255,255,0.88)', fontWeight: '600' },

      phoneSection: {gap: 8 },
      phoneHeaderRow: {
        flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
  },
      validBadge: {fontSize: 11.5, fontWeight: '800', color: T.green },
      phoneCapsule: {
        height: 56,
      borderRadius: 15,
      borderWidth: 1.5,
      borderColor: '#CBD5E1',
      backgroundColor: '#F8FAFC',
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      gap: 10,
  },
      phoneCapsuleFocused: {
        borderColor: T.navy,
      backgroundColor: '#FFFFFF',
  },
      phoneCapsuleValid: {
        borderColor: T.green,
      backgroundColor: '#FFFFFF',
  },
      countryPill: {
        paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 10,
      backgroundColor: '#EFF6FF',
      borderWidth: 1,
      borderColor: '#DBEAFE',
  },
      countryText: {fontSize: 14, fontWeight: '800', color: T.navy },
      phoneInputField: {
        flex: 1,
      fontSize: 17,
      fontWeight: '800',
      color: T.text1,
      letterSpacing: 0.5,
      paddingVertical: 0,
  },
      clearBtn: {
        width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: '#E2E8F0',
      alignItems: 'center',
      justifyContent: 'center',
  },

      ctaWrap: {
        borderRadius: 15,
      overflow: 'hidden',
      shadowColor: '#E58E00',
      shadowOffset: {width: 0, height: 5 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 4,
  },
      ctaDisabled: {shadowOpacity: 0, elevation: 0 },
      ctaGradient: {
        height: 54,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
  },
      ctaText: {fontSize: 15.5, fontWeight: '900', color: '#FFFFFF' },

      otpLinkBtn: {alignItems: 'center', paddingVertical: 4 },
      otpLinkText: {color: T.navy, fontSize: 14, fontWeight: '800' },

      registerFooter: {
        alignItems: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: '#FFFFFF',
      borderWidth: 1,
      borderColor: '#E2E8F0',
  },
      registerFooterText: {fontSize: 13.5, fontWeight: '600', color: T.text2 },
      registerFooterLink: {color: '#D97706', fontWeight: '900' },

      // PIN Step
      pinHeroCenter: {alignItems: 'center', gap: 6, paddingBottom: 4 },
      roleHeroPill: {
        flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: 'rgba(255,160,0,0.22)',
      borderWidth: 1,
      borderColor: 'rgba(252,211,77,0.5)',
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderRadius: 999,
      marginTop: 2,
  },
      roleHeroPillText: {fontSize: 11.5, fontWeight: '800', color: '#FEF3C7' },
      pinBody: {
        flex: 1,
      paddingHorizontal: 16,
      marginTop: -20,
      justifyContent: 'space-between',
      paddingBottom: 20,
  },
      pinCard: {
        backgroundColor: '#FFFFFF',
      borderRadius: 20,
      padding: 20,
      borderWidth: 1,
      borderColor: '#E2E8F0',
      alignItems: 'center',
      gap: 16,
      shadowColor: '#0A1D37',
      shadowOffset: {width: 0, height: 6 },
      shadowOpacity: 0.06,
      shadowRadius: 14,
      elevation: 3,
  },
      pinPrompt: {fontSize: 11, fontWeight: '800', color: T.text3, letterSpacing: 0.8 },
      biometric: {fontSize: 12.5, fontWeight: '600', color: T.text3 },
      keypadWrap: {gap: 14, alignItems: 'center' },
      forgotBtn: {paddingVertical: 6 },
      forgot: {color: T.navy, fontSize: 13.5, fontWeight: '800' },
});
