import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Modal,
  ActivityIndicator,
  Image,
  Platform,
  RefreshControl,
  StatusBar,
  KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from "react-native-linear-gradient";
import { RootStackParams } from '../../navigation/RootNavigator';
import { Logo } from '../../components/ui/Logo';
import { CountdownTimer, parseDurationStringToSeconds } from '../../components/ui/CountdownTimer';
import { CarouselCardsSkeleton } from '../../components/ui/Skeleton';
import {
  MarketCard,
  MarketSectionShowcase,
  formatMarketExpiryLabel,
  resolveMarketExpiryProps,
} from '../../components/ui/MarketCard';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { APP_VERSION_LABEL } from '../../constants/appVersion';
import { productIcon } from '../../constants/mockData';
import { NotificationConsentModal } from '../../components/ui/NotificationConsentModal';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';
import { saveCachedSnapshot, loadCachedSnapshot } from '../../store/offlineStore';

type Props = NativeStackScreenProps<RootStackParams, 'PublicLanding'>;
type PromptAction = 'bid' | 'proposal' | 'browseItems' | 'browseRequests' | 'detail';

const SPECIES_PHOTOS = {
  prawns: require('../../../assets/species/prawns.jpg'),
  rohu: require('../../../assets/species/rohu.jpg'),
  fish: require('../../../assets/species/fish.jpg'),
  pomfret: require('../../../assets/species/pomfret.jpg'),
};

const MARKET_BANNERS = [
  {
    id: 'seafood',
    image: require('../../../assets/banners/seafood_banner.jpg'),
    tag: 'SEA FOOD & AQUA FOOD',
    title: 'Fresh Coastal & Aqua Harvest',
    subtitle: 'Fish · Prawns · Crab · Lobster — Direct Bids & Orders',
    cta: 'Start Trading →',
  },
  {
    id: 'aquafood',
    image: require('../../../assets/banners/aquafood_banner.jpg'),
    tag: 'DIRECT FARM-TO-BUYER',
    title: 'Bulk Seafood & Aqua Marketplace',
    subtitle: 'Verified farmers, coastal sellers & bulk buyers in one place',
    cta: 'Join Free →',
  },
];

const getSpeciesPhoto = (name?: string | null) => {
  const n = String(name || '').toLowerCase();
  if (n.includes('prawn') || n.includes('shrimp') || n.includes('vannamei') || n.includes('scampi')) {
    return SPECIES_PHOTOS.prawns;
  }
  if (n.includes('rohu') || n.includes('catla') || n.includes('carp') || n.includes('aqua') || n.includes('freshwater')) {
    return SPECIES_PHOTOS.rohu;
  }
  if (n.includes('pomfret')) {
    return SPECIES_PHOTOS.pomfret;
  }
  if (n.includes('fish') || n.includes('seer') || n.includes('mackerel') || n.includes('tuna') || n.includes('salmon')) {
    return SPECIES_PHOTOS.fish;
  }
  return null;
};

const PROMPT_COPY: Record<
  PromptAction,
  { icon: string; eyebrow: string; title: string; sub: string; primary: string }
> = {
  bid: {
    icon: 'gavel',
    eyebrow: 'BUYER TRADING ACCESS',
    title: 'Register to Place a Bid',
    sub: 'Join SarwaMart free to bid directly on verified coastal & aqua harvests.',
    primary: "Register as Buyer — It's Free",
  },
  proposal: {
    icon: 'send',
    eyebrow: 'SELLER TRADING ACCESS',
    title: 'Register to Submit a Proposal',
    sub: 'Join SarwaMart free to quote on active buyer requirements and grow sales.',
    primary: "Register as Seller — It's Free",
  },
  browseItems: {
    icon: 'package',
    eyebrow: 'LIVE MARKETPLACE',
    title: 'Sign in to Browse All Lots',
    sub: 'Create a free account to explore every live seafood & aqua harvest lot.',
    primary: 'Create Free Account',
  },
  browseRequests: {
    icon: 'search',
    eyebrow: 'BUYER DEMAND DESK',
    title: 'Sign in to Browse All Orders',
    sub: 'Create a free account to view every active buyer order and send proposals.',
    primary: 'Create Free Account',
  },
  detail: {
    icon: 'lock',
    eyebrow: 'VERIFIED TRADE DETAILS',
    title: 'Sign in to View Full Details',
    sub: 'Unlock seller verification, origin port/farm, grade specs & instant bidding.',
    primary: 'Create Free Account',
  },
};

const PROMPT_HIGHLIGHTS = [
  { icon: 'shield', tint: '#007A20', bg: '#ECFDF5', title: 'Verified Only', sub: 'KYC-checked traders' },
  { icon: 'lock', tint: '#0A3A82', bg: '#EFF6FF', title: 'OTP + 6-Digit PIN', sub: 'Fast, secure login' },
  { icon: 'anchor', tint: '#0369A1', bg: '#F0F9FF', title: 'Direct Sourcing', sub: 'Farm & harbour direct' },
  { icon: 'gavel', tint: '#D97706', bg: '#FFFBEB', title: 'Live Bidding', sub: 'Transparent pricing' },
] as const;

const getSeedSeconds = (guid: string) => {
  if (!guid) return 3600;
  let code = 0;
  for (let i = 0; i < guid.length; i++) {
    code += guid.charCodeAt(i);
  }
  return (code % 3600) + 1200;
};

const formatExpiryDateLabel = (entry: any): string => {
  const rawIso = entry?.expiresAt || entry?.expiryDate || entry?.validUntil || entry?.bidEndDate;
  const rawDuration = entry?.expiry || entry?.timeRemaining;
  let targetDate: Date | null = null;

  if (rawIso) {
    const d = new Date(rawIso);
    if (!isNaN(d.getTime())) targetDate = d;
  }
  if (!targetDate && rawDuration) {
    const secs = parseDurationStringToSeconds(String(rawDuration));
    if (secs !== null) {
      targetDate = new Date(Date.now() + secs * 1000);
    } else {
      const d = new Date(rawDuration);
      if (!isNaN(d.getTime())) targetDate = d;
    }
  }
  if (!targetDate) return '';

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = targetDate.getDate();
  const mon = months[targetDate.getMonth()];
  let hours = targetDate.getHours();
  const mins = String(targetDate.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day} ${mon}, ${hours}:${mins} ${ampm}`;
};

const resolveEntryExpiryProps = (entry: any) => {
  const rawExpiresAt = entry?.expiresAt || entry?.expiryDate || entry?.validUntil || entry?.expiry;
  if (rawExpiresAt) {
    return { expiresAt: String(rawExpiresAt), seedSeconds: undefined };
  }
  return { expiresAt: undefined, seedSeconds: getSeedSeconds(entry?.id) };
};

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

// 6-Digit Individual Textbox Input Component
const SixDigitPinInput: React.FC<{
  value: string;
  onChange: (val: string) => void;
  showDigits?: boolean;
  hasError?: boolean;
}> = ({ value, onChange, showDigits = false, hasError = false }) => {
  const inputRefs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);
  const digits = value.split('').concat(Array(6).fill('')).slice(0, 6);

  const handleChangeText = (text: string, index: number) => {
    const cleaned = text.replace(/\D/g, '');
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6);
      onChange(pasted);
      inputRefs.current[Math.min(pasted.length, 5)]?.focus();
      return;
    }

    const newArr = [...digits];
    if (cleaned.length > 0) {
      newArr[index] = cleaned[cleaned.length - 1];
      const nextVal = newArr.join('').slice(0, 6);
      onChange(nextVal);
      if (index < 5) {
        inputRefs.current[index + 1]?.focus();
      }
    } else {
      newArr[index] = '';
      const nextVal = newArr.join('').slice(0, 6);
      onChange(nextVal);
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      const newArr = [...digits];
      newArr[index - 1] = '';
      onChange(newArr.join(''));
      inputRefs.current[index - 1]?.focus();
    }
  };

  return (
    <View style={styles.pinBoxesRow}>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const isFilled = Boolean(digits[i]);
        const isFocused = focusedIndex === i;
        return (
          <TextInput
            key={i}
            ref={(el) => {
              inputRefs.current[i] = el;
            }}
            value={digits[i]}
            onChangeText={(t) => handleChangeText(t, i)}
            onKeyPress={(e) => handleKeyPress(e, i)}
            onFocus={() => setFocusedIndex(i)}
            onBlur={() => setFocusedIndex(-1)}
            keyboardType="number-pad"
            inputMode="numeric"
            showSoftInputOnFocus
            maxLength={6}
            secureTextEntry={!showDigits}
            selectionColor={T.navy}
            style={[
              styles.pinSquareBox,
              isFocused && styles.pinSquareBoxFocused,
              isFilled && styles.pinSquareBoxFilled,
              hasError && styles.pinSquareBoxError,
            ]}
          />
        );
      })}
    </View>
  );
};

const SectionPlaceholder: React.FC<{
  loading: boolean;
  title: string;
  sub: string;
  emoji: string;
  themeColor: string;
  onRefresh: () => void;
}> = ({ loading, title, sub, emoji, themeColor, onRefresh }) => {
  if (loading) {
    return (
      <CarouselCardsSkeleton
        count={2}
        tone={themeColor === T.amber ? 'amber' : 'navy'}
      />
    );
  }
  return (
    <View style={styles.placeholderCard}>
      <View style={styles.emptyRow}>
        <View style={[styles.emptyIconCircle, { backgroundColor: `${themeColor}12` }]}>
          <Text style={[styles.emptyIconText, { color: themeColor }]}>{emoji}</Text>
        </View>
        <View style={styles.emptyTextCol}>
          <Text style={styles.emptyTitle}>{title}</Text>
          <Text style={styles.emptySub} numberOfLines={2}>{sub}</Text>
        </View>
        <TouchableOpacity
          onPress={onRefresh}
          activeOpacity={0.7}
          style={[styles.refreshBtn, { borderColor: themeColor }]}
        >
          <Icon name="refresh" size={12} color={themeColor} />
          <Text style={[styles.refreshBtnText, { color: themeColor }]}>Reload</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const RegisterPrompt: React.FC<{
  open: boolean;
  onClose: () => void;
  onRegister: () => void;
  onLogin: () => void;
  action: PromptAction;
}> = ({ open, onClose, onRegister, onLogin, action }) => {
  const t = useT();
  const copy = PROMPT_COPY[action];
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} activeOpacity={1} />
        <View style={styles.promptSheetOuter}>
          {/* Curved Royal Marine Navy Header Banner */}
          <LinearGradient
            colors={['#0A3A82', '#104698', '#0A2758']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.promptNavyHeader}
          >
            <View style={styles.loginHandleLight} />

            <View style={styles.promptHeaderRow}>
              <View style={styles.promptHeroIconWrap}>
                <Icon name={copy.icon} size={22} color="#FCD34D" />
              </View>
              <View style={styles.promptTitleCol}>
                <Text style={styles.loginEyebrow}>{t(copy.eyebrow)}</Text>
                <Text style={styles.promptHeroTitle}>{t(copy.title)}</Text>
                <Text style={styles.promptHeroSub}>{t(copy.sub)}</Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.loginCloseGlassBtn}
                activeOpacity={0.8}
                accessibilityLabel="Close"
              >
                <Icon name="x" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </LinearGradient>

          {/* Crisp White Body with 2x2 Trust Grid + Gradient CTAs */}
          <SafeAreaView edges={['bottom']} style={styles.promptSheetBody}>
            <View style={styles.promptGrid}>
              {PROMPT_HIGHLIGHTS.map(item => (
                <View key={item.title} style={styles.promptTile}>
                  <View style={[styles.promptTileIcon, { backgroundColor: item.bg }]}>
                    <Icon name={item.icon} size={15} color={item.tint} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.promptTileTitle} numberOfLines={1}>
                      {t(item.title)}
                    </Text>
                    <Text style={styles.promptTileSub} numberOfLines={1}>
                      {t(item.sub)}
                    </Text>
                  </View>
                </View>
              ))}
            </View>

            <TouchableOpacity
              activeOpacity={0.88}
              onPress={onRegister}
              style={styles.promptPrimaryWrap}
            >
              <LinearGradient
                colors={['#FFA000', '#E58E00']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.promptPrimaryBtn}
              >
                <Text style={styles.promptPrimaryText}>{t(copy.primary)}</Text>
                <Icon name="arrowR" size={16} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.82}
              onPress={onLogin}
              style={styles.promptSecondaryBtn}
            >
              <Icon name="user" size={15} color={T.navy} />
              <Text style={styles.promptSecondaryText}>{t('Already have an account? Sign In')}</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={onClose} style={styles.browseBtn} activeOpacity={0.7}>
              <Text style={styles.browseBtnText}>{t('Continue browsing')}</Text>
            </TouchableOpacity>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
};

// PIN Login Bottom Sheet Modal Component — Redesigned Royal Marine Navy + Amber Theme
const LoginBottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  onPerformPINLogin: (phone: string, pin: string, setLoggingIn: (v: boolean) => void, setError: (msg: string) => void) => void;
  onRegister: () => void;
}> = ({ open, onClose, onPerformPINLogin, onRegister }) => {
  const t = useT();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  const resetFields = () => {
    setPhone('');
    setPin('');
    setPhoneFocused(false);
    setShowPin(false);
    setErrorMsg('');
    setLoggingIn(false);
  };

  useEffect(() => {
    if (open) {
      resetFields();
    }
  }, [open]);

  const handleClose = () => {
    resetFields();
    onClose();
  };

  const isValidPhone = /^\d{10}$/.test(phone);
  const isValidPin = /^\d{6}$/.test(pin);
  const canSubmit = isValidPhone && isValidPin;

  const handleSubmit = () => {
    if (!canSubmit || loggingIn) return;
    onPerformPINLogin(phone, pin, setLoggingIn, setErrorMsg);
  };

  const getStatusHelperText = () => {
    if (!phone) return t('Enter your 10-digit registered mobile number');
    if (!isValidPhone) return `${10 - phone.length} more mobile digit(s) needed`;
    if (!pin) return t('Enter your 6-digit security PIN below');
    if (!isValidPin) return `Enter ${6 - pin.length} more PIN digit(s)`;
    return t('Ready to sign in! Tap Sign In below');
  };

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.modalBackdrop, { paddingBottom: effectiveBottomInset }]}
        onLayout={onContainerLayout}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={handleClose} activeOpacity={1} />
        <View style={styles.loginSheetOuter}>
        {/* Curved Royal Marine Navy Header Banner */}
        <LinearGradient
          colors={['#0A3A82', '#104698', '#0A2758']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.loginNavyHeader}
        >
          <View style={styles.loginHandleLight} />

          <View style={styles.loginTopRow}>
            <View style={styles.loginTitleBlock}>
              <Text style={styles.loginEyebrow}>{t('WELCOME BACK')}</Text>
              <Text style={styles.loginSheetTitle}>{t('Sign In with 6-Digit PIN')}</Text>
              <Text style={styles.loginSheetSub}>
                {t('Access your live listings, bids, orders & invoices')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.loginCloseGlassBtn}
              activeOpacity={0.8}
              accessibilityLabel="Close login"
            >
              <Icon name="x" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Crisp White Form Body */}
        <ScrollView
          bounces={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.loginSheetBody}
        >
          {errorMsg ? (
            <View style={styles.errorBannerBox} accessibilityRole="alert">
              <Icon name="alert" size={15} color="#DC2626" />
              <Text style={styles.errorBannerText}>{errorMsg}</Text>
            </View>
          ) : null}

          {/* 1. Unified Tactile +91 Mobile Capsule */}
          <View style={styles.inputFieldGroup}>
            <View style={styles.labelWithCheckRow}>
              <Text style={styles.fieldLabelText}>{t('MOBILE NUMBER')}</Text>
              {isValidPhone ? (
                <View style={styles.validMiniPill}>
                  <Icon name="check" size={11} color={T.green} />
                  <Text style={styles.checkText}>{t('10 Digits')}</Text>
                </View>
              ) : (
                <Text style={styles.digitCounterText}>{phone.length}/10</Text>
              )}
            </View>

            <View
              style={[
                styles.loginPhoneCapsule,
                phoneFocused && styles.loginPhoneCapsuleFocused,
                isValidPhone && styles.loginPhoneCapsuleValid,
              ]}
            >
              <View style={styles.flagPill}>
                <Text style={styles.flagText}>🇮🇳 +91</Text>
              </View>
              <TextInput
                value={phone}
                onChangeText={(txt) => {
                  setPhone(txt.replace(/\D/g, '').slice(0, 10));
                  setErrorMsg('');
                }}
                onFocus={() => setPhoneFocused(true)}
                onBlur={() => setPhoneFocused(false)}
                placeholder={t('Enter 10-digit mobile')}
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                inputMode="numeric"
                showSoftInputOnFocus
                maxLength={10}
                selectionColor={T.navy}
                style={styles.loginPhoneInput}
              />
              {phone.length > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    setPhone('');
                    setErrorMsg('');
                  }}
                  style={styles.loginClearBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Icon name="x" size={12} color={T.text3} />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* 2. 6-Digit PIN Input with Show/Hide Toggle */}
          <View style={styles.inputFieldGroup}>
            <View style={styles.pinLabelRow}>
              <Text style={styles.fieldLabelText}>{t('6-DIGIT SECURITY PIN')}</Text>
              <View style={styles.pinRightControls}>
                <TouchableOpacity
                  onPress={() => setShowPin(v => !v)}
                  style={styles.showPinPill}
                  activeOpacity={0.75}
                >
                  <Text style={styles.showPinPillText}>{showPin ? t('Hide') : t('Show')}</Text>
                </TouchableOpacity>
                <Text style={[styles.pinCountText, isValidPin ? { color: T.green } : null]}>
                  {isValidPin ? '✓ 6/6' : `${pin.length}/6`}
                </Text>
              </View>
            </View>

            <SixDigitPinInput
              value={pin}
              onChange={(val) => {
                setPin(val);
                setErrorMsg('');
              }}
              showDigits={showPin}
              hasError={Boolean(errorMsg)}
            />
          </View>

          {/* Compact Guidance Strip */}
          <View style={[styles.statusGuidanceBox, canSubmit && styles.statusGuidanceBoxReady]}>
            <Icon
              name={canSubmit ? 'checkCircle' : 'info'}
              size={14}
              color={canSubmit ? T.green : T.text3}
            />
            <Text style={[styles.statusGuidanceText, canSubmit && styles.statusGuidanceTextReady]}>
              {getStatusHelperText()}
            </Text>
          </View>

          {/* Gradient Sign In CTA */}
          <TouchableOpacity
            activeOpacity={canSubmit ? 0.88 : 1}
            onPress={handleSubmit}
            disabled={!canSubmit || loggingIn}
            style={[
              styles.loginActionBtnWrap,
              !canSubmit && styles.loginActionBtnDisabledWrap,
            ]}
          >
            <LinearGradient
              colors={
                canSubmit && !loggingIn
                  ? ['#FFA000', '#E58E00']
                  : ['#CBD5E1', '#94A3B8']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.loginActionBtn}
            >
              {loggingIn ? (
                <View style={styles.loginBtnInner}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.loginActionBtnTextEnabled}>{t('Signing in…')}</Text>
                </View>
              ) : (
                <Text style={styles.loginActionBtnTextEnabled}>
                  {canSubmit ? t('Sign In →') : t('Enter Mobile & 6-Digit PIN')}
                </Text>
              )}
            </LinearGradient>
          </TouchableOpacity>

          {/* Register Footer */}
          <TouchableOpacity
            onPress={onRegister}
            style={styles.createAccountLinkBtn}
            activeOpacity={0.75}
          >
            <Text style={styles.createAccountLinkText}>
              {t('New to SarwaMart?')}{' '}
              <Text style={styles.createAccountAccent}>{t('Register Free →')}</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export const PublicLandingScreen: React.FC<Props> = ({ navigation }) => {
  const t = useT();
  const { apiBaseUrl, setToken, setRole, setLoggedIn, setUser, setRegisteredPhone, setRegistrationStatus } = useAppStore();
  const [promptOpen, setPromptOpen] = useState(false);
  const [loginSheetOpen, setLoginSheetOpen] = useState(false);
  const [promptAction, setPromptAction] = useState<PromptAction>('bid');
  const [search, setSearch] = useState('');

  const [items, setItems] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loadingItems, setLoadingItems] = useState(true);
  const [loadingRequests, setLoadingRequests] = useState(true);

  // Visual Species Stories Discovery & Filter State
  const [activeRoleTile, setActiveRoleTile] = useState<'buy' | 'sell'>('buy');
  const [selectedProductLine, setSelectedProductLine] = useState<'All' | 'Sea Food' | 'Aqua Food'>('All');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedSubcategoryName, setSelectedSubcategoryName] = useState<string | null>(null);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setBannerIndex(prev => (prev + 1) % MARKET_BANNERS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const resetAllFilters = () => {
    setSearch('');
    setSelectedProductLine('All');
    setSelectedCategoryId(null);
    setSelectedSubcategoryName(null);
  };

  const [refreshing, setRefreshing] = useState(false);

  const fetchListings = async (silent = false) => {
    if (!silent) setLoadingItems(true);
    try {
      const cached = await loadCachedSnapshot<any[]>('public_listings');
      if (cached?.data?.length && items.length === 0) {
        setItems(cached.data);
      }
      const url = getApiUrl('/api/v1/listings/public?pageSize=15', apiBaseUrl);
      console.log('Fetching public listings from:', url);
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const list = data.items || [];
        setItems(list);
        saveCachedSnapshot('public_listings', list);
      }
    } catch (err) {
      console.warn('Failed to fetch public listings (using offline cache if available):', err);
    } finally {
      if (!silent) setLoadingItems(false);
    }
  };

  const fetchRequests = async (silent = false) => {
    if (!silent) setLoadingRequests(true);
    try {
      const cached = await loadCachedSnapshot<any[]>('public_requests');
      if (cached?.data?.length && requests.length === 0) {
        setRequests(cached.data);
      }
      const url = getApiUrl('/api/v1/requests/public?pageSize=15', apiBaseUrl);
      console.log('Fetching public requests from:', url);
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const list = data.items || [];
        setRequests(list);
        saveCachedSnapshot('public_requests', list);
      }
    } catch (err) {
      console.warn('Failed to fetch public requests (using offline cache if available):', err);
    } finally {
      if (!silent) setLoadingRequests(false);
    }
  };

  const fetchCategories = async () => {
    try {
      const cached = await loadCachedSnapshot<any[]>('public_categories');
      if (cached?.data?.length && categories.length === 0) {
        setCategories(cached.data);
      }
      const url = getApiUrl('/api/v1/categories', apiBaseUrl);
      console.log('Fetching categories from:', url);
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setCategories(data || []);
        saveCachedSnapshot('public_categories', data || []);
      }
    } catch (err) {
      console.warn('Failed to fetch categories (using offline cache if available):', err);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      fetchListings(true),
      fetchRequests(true),
      fetchCategories(),
    ]);
    setRefreshing(false);
  };

  useEffect(() => {
    fetchListings();
    fetchRequests();
    fetchCategories();
  }, [apiBaseUrl]);

  const showPrompt = (action: PromptAction) => {
    setPromptAction(action);
    setPromptOpen(true);
  };

  const handleRegister = () => {
    setPromptOpen(false);
    setLoginSheetOpen(false);
    navigation.navigate('MobileEntry', { mode: 'register' });
  };

  const handleLoginClick = () => {
    setPromptOpen(false);
    setLoginSheetOpen(true);
  };

  const handlePINLoginSubmit = async (
    phone: string,
    pin: string,
    setLoggingIn: (v: boolean) => void,
    setError: (msg: string) => void
  ) => {
    setLoggingIn(true);
    setError('');

    const loginUrl = getApiUrl('/api/v1/auth/pin/login', apiBaseUrl);
    console.log(`Submitting PIN login to: ${loginUrl} for phone: ${phone}`);

    try {
      // 1. Call POST /api/v1/auth/pin/login
      const response = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, pin }),
      });

      if (response.ok) {
        const loginData = await response.json().catch(() => ({}));
        console.log('PIN Login success response:', loginData);

        const accessToken = loginData.accessToken || loginData.token || '';
        const refreshToken = loginData.refreshToken || '';

        if (accessToken) {
          // 2. Securely store accessToken and refreshToken
          await AsyncStorage.setItem('sm_access_token', accessToken);
          await AsyncStorage.setItem('sm_auth_token', accessToken);
          if (refreshToken) {
            await AsyncStorage.setItem('sm_refresh_token', refreshToken);
          }
          setToken(accessToken);
          setRegisteredPhone(phone);

          // 3. Fetch User Profile & Role from GET /api/v1/auth/me and Registration Status
          let resolvedRole: 'seller' | 'buyer' = 'seller';
          let regStatus = loginData.registrationStatus || loginData.status || '';
          try {
            const meUrl = getApiUrl('/api/v1/auth/me', apiBaseUrl);
            const meRes = await fetch(meUrl, {
              method: 'GET',
              headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
              },
            });

            if (meRes.ok) {
              const meData = await meRes.json();
              console.log('GET /api/v1/auth/me success profile:', meData);
              setUser(meData);
              regStatus = meData.registrationStatus || meData.status || regStatus;
              const userRoleStr = (meData.role || meData.tradeRole || meData.userRole || meData.type || '').toLowerCase();
              if (userRoleStr.includes('buyer') || userRoleStr.includes('trader')) {
                resolvedRole = 'buyer';
              } else {
                resolvedRole = 'seller';
              }
            } else {
              console.warn('/api/v1/auth/me returned status:', meRes.status);
              const loginRole = (loginData.role || loginData.userRole || '').toLowerCase();
              if (loginRole.includes('buyer')) resolvedRole = 'buyer';
            }

            if (!regStatus) {
              const regUrl = getApiUrl('/api/v1/registration/status', apiBaseUrl);
              const regRes = await fetch(regUrl, {
                method: 'GET',
                headers: {
                  'Authorization': `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
              });
              if (regRes.ok) {
                const regData = await regRes.json();
                regStatus = regData.status || (regData.isLocked ? 'UnderReview' : '');
              }
            }
          } catch (meErr) {
            console.warn('Error fetching /api/v1/auth/me:', meErr);
          }

          setLoggingIn(false);
          setRole(resolvedRole);
          setLoggedIn(true);
          setLoginSheetOpen(false);
          if (regStatus) {
            setRegistrationStatus(regStatus);
          }

          // 4. Navigate based on registrationStatus (§1 of BUSINESS_PROFILE_SPEC.md)
          const normalizedStatus = String(regStatus || '').toLowerCase();
          if (normalizedStatus === 'registered') {
            navigation.replace('BusinessProfile', { token: accessToken, phone });
          } else if (normalizedStatus === 'rejected') {
            navigation.replace('BusinessProfile', { token: accessToken, phone, initialStep: 7 });
          } else if (normalizedStatus === 'underreview' || normalizedStatus === 'under_review') {
            navigation.replace('UnderReview');
          } else {
            navigation.replace(resolvedRole === 'buyer' ? 'BuyerTabs' : 'SellerTabs');
          }
        } else {
          setLoggingIn(false);
          setError('Login succeeded but no access token was returned.');
        }
      } else {
        setLoggingIn(false);
        setError('Invalid mobile number or 6-digit PIN. Please try again.');
      }
    } catch (err) {
      console.warn('Error calling PIN login API:', err);
      setLoggingIn(false);
      setError('Network error connecting to login server.');
    }
  };

  // Deduplicate categories by name when showing all lines, and filter by selected product line
  const visibleCategories = React.useMemo(() => {
    const filtered = categories.filter(c => {
      if (selectedProductLine === 'All') return true;
      const ptStr = String(c.productTypeName || c.productType || '').toLowerCase();
      if (!ptStr) return true;
      if (selectedProductLine === 'Aqua Food') {
        return ptStr.includes('aqua') || ptStr.includes('inland') || ptStr.includes('farm');
      }
      return !ptStr.includes('aqua') || ptStr.includes('sea') || ptStr.includes('marine');
    });
    const seen = new Map<string, any>();
    for (const c of filtered) {
      const key = String(c.name || '').trim().toLowerCase();
      if (!key) continue;
      if (!seen.has(key)) {
        seen.set(key, {
          ...c,
          _ids: [c.id],
          subcategories: [...(c.subcategories || c.subCategories || [])],
        });
      } else {
        const existing = seen.get(key);
        existing._ids.push(c.id);
        const existingSubNames = new Set(
          existing.subcategories.map((s: any) => String(typeof s === 'string' ? s : s.name).toLowerCase())
        );
        for (const sub of c.subcategories || c.subCategories || []) {
          const subName = String(typeof sub === 'string' ? sub : sub.name).toLowerCase();
          if (!existingSubNames.has(subName)) {
            existing.subcategories.push(sub);
            existingSubNames.add(subName);
          }
        }
      }
    }
    return Array.from(seen.values());
  }, [categories, selectedProductLine]);

  const selectedCategoryObj = visibleCategories.find(c => c.id === selectedCategoryId);
  const activeSubcategories: any[] = selectedCategoryObj?.subcategories || selectedCategoryObj?.subCategories || [];

  const matchesProductLine = (entry: any) => {
    if (selectedProductLine === 'All') return true;
    const ptStr = String(
      entry.productTypeName || entry.productType || entry.category || ''
    ).toLowerCase();
    if (selectedProductLine === 'Aqua Food') {
      return ptStr.includes('aqua') || ptStr.includes('freshwater') || ptStr.includes('rohu') || ptStr.includes('vannamei');
    }
    return !ptStr.includes('aqua') || ptStr.includes('sea') || ptStr.includes('marine');
  };

  const matchesSelectedCategory = (entry: any) => {
    if (!selectedCategoryId) return true;
    if (selectedCategoryObj?._ids?.includes(entry.categoryId)) return true;
    if (entry.categoryId === selectedCategoryId) return true;
    if (selectedCategoryObj?.name && entry.category) {
      return entry.category.toLowerCase() === selectedCategoryObj.name.toLowerCase();
    }
    return false;
  };

  const filteredItems = items.filter(i => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q ||
      i.name?.toLowerCase().includes(q) ||
      i.category?.toLowerCase().includes(q) ||
      i.subcategory?.toLowerCase().includes(q) ||
      i.region?.toLowerCase().includes(q) ||
      i.branchName?.toLowerCase().includes(q);

    const matchesCat = matchesSelectedCategory(i);
    const matchesSub = !selectedSubcategoryName || i.subcategory?.toLowerCase() === selectedSubcategoryName.toLowerCase();
    return matchesSearch && matchesCat && matchesSub && matchesProductLine(i);
  });

  const filteredRequests = requests.filter(r => {
    const q = search.toLowerCase().trim();
    const matchesSearch = !q ||
      r.category?.toLowerCase().includes(q) ||
      r.subcategory?.toLowerCase().includes(q) ||
      r.destinationRegion?.toLowerCase().includes(q) ||
      r.branchName?.toLowerCase().includes(q);

    const matchesCat = matchesSelectedCategory(r);
    const matchesSub = !selectedSubcategoryName || r.subcategory?.toLowerCase() === selectedSubcategoryName.toLowerCase();
    return matchesSearch && matchesCat && matchesSub && matchesProductLine(r);
  });

  const activeFilterCount =
    (selectedProductLine !== 'All' ? 1 : 0) +
    (selectedCategoryId ? 1 : 0) +
    (selectedSubcategoryName ? 1 : 0);

  // Build Visual Species Story items from live API categories (with clean fallback if still loading)
  const storyItems =
    visibleCategories.length > 0
      ? visibleCategories
      : [
          { id: 'fallback_prawn', name: 'Prawn', _isFallback: true },
          { id: 'fallback_fish', name: 'Fish', _isFallback: true },
          { id: 'fallback_rohu', name: 'Rohu', _isFallback: true },
          { id: 'fallback_pomfret', name: 'Pomfret', _isFallback: true },
          { id: 'fallback_crab', name: 'Crab', _isFallback: true },
        ];

  const listingsSection = (
    <MarketSectionShowcase
      variant="listing"
      title={`🐟 ${t('Live Seller Stock')}`}
      countLabel={`${filteredItems.length} ${t('Live')}`}
      actionLabel="Explore ›"
      onActionPress={() => showPrompt('browseItems')}
    >
      {filteredItems.length === 0 ? (
        <View style={{ paddingHorizontal: 12 }}>
          <SectionPlaceholder
            loading={loadingItems}
            title={t('No Live Seller Stock Found')}
            sub={t('Verified farmers post fresh daily harvest lots. Tap reload or register to bid first.')}
            emoji="🎣"
            themeColor={T.navy}
            onRefresh={fetchListings}
          />
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carouselScrollRow}
        >
          {filteredItems.map(item => {
            const coverUrl =
              item.images && item.images.length > 0
                ? item.images.find((img: any) => img.isCover)?.imageUrl || item.images[0].imageUrl
                : null;
            const expiryProps = resolveMarketExpiryProps(item);
            const expiryDateText = formatMarketExpiryLabel(item);

            return (
              <MarketCard
                key={item.id}
                variant="listing"
                layout="carousel"
                title={item.name}
                meta={`${item.region || item.branchName || 'Kakinada Hub'} · ${item.quantityRemaining} ${item.uom}`}
                speciesHint={item.subcategory || item.category || item.name}
                imageUrl={coverUrl}
                topRightBadge={`✓ Gr. ${item.grade || 'A'}`}
                expiresAt={expiryProps.expiresAt}
                seedSeconds={expiryProps.seedSeconds}
                expiryLabel={expiryDateText}
                priceLabel={item.saleType === 'Auction' ? 'Live Auction' : 'Direct Sale'}
                priceSubLabel={item.freshness || 'Iced Fresh'}
                ctaLabel={item.saleType === 'Auction' ? 'Bid →' : 'Buy →'}
                ctaTone="amber"
                onCtaPress={() => showPrompt('bid')}
                onPress={() => showPrompt('detail')}
              />
            );
          })}
        </ScrollView>
      )}
    </MarketSectionShowcase>
  );

  const requestsSection = (
    <MarketSectionShowcase
      variant="request"
      title={`📦 ${t('Active Buyer Orders')}`}
      countLabel={`${filteredRequests.length} ${t('open')}`}
      actionLabel="See all ›"
      onActionPress={() => showPrompt('browseRequests')}
    >
      {filteredRequests.length === 0 ? (
        <View style={{ paddingHorizontal: 12 }}>
          <SectionPlaceholder
            loading={loadingRequests}
            title={t('No Active Buyer Orders')}
            sub={t('Verified buying desks post bulk orders daily. Register as a seller to submit proposals.')}
            emoji="📦"
            themeColor={T.amber}
            onRefresh={fetchRequests}
          />
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carouselScrollRow}
        >
          {filteredRequests.map(req => {
            const coverUrl =
              req.images && req.images.length > 0
                ? req.images.find((img: any) => img.isCover)?.imageUrl || req.images[0].imageUrl
                : null;
            const expiryProps = resolveMarketExpiryProps(req);
            const expiryDateText = formatMarketExpiryLabel(req);

            return (
              <MarketCard
                key={req.id}
                variant="request"
                layout="carousel"
                title={req.subcategory || req.category}
                meta={`${req.targetQuantity} ${req.uom} · ${req.destinationRegion || req.branchName || 'Kakinada Hub'}`}
                speciesHint={req.subcategory || req.category}
                imageUrl={coverUrl}
                topRightBadge={t('Buying Demand')}
                expiresAt={expiryProps.expiresAt}
                seedSeconds={expiryProps.seedSeconds}
                expiryLabel={expiryDateText}
                priceLabel={
                  req.targetPricePerUnit ? `₹${req.targetPricePerUnit}/${req.uom}` : 'Open Offer'
                }
                priceSubLabel={req.deliveryPref || 'Direct Quote'}
                ctaLabel="Quote →"
                ctaTone="navy"
                onCtaPress={() => showPrompt('proposal')}
                onPress={() => showPrompt('detail')}
              />
            );
          })}
        </ScrollView>
      )}
    </MarketSectionShowcase>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <NotificationConsentModal />

      {/* 1. Clean White Brand Header (Logo Only — No Extra Brand Text) */}
      <View style={styles.storyHeader}>
        <Logo width={136} />
        <View style={styles.headerRightGroup}>
          <TouchableOpacity
            onPress={() => setSearchOpen(v => !v)}
            style={[styles.headerIconBtn, (searchOpen || search.trim().length > 0) && styles.headerIconBtnActive]}
            activeOpacity={0.8}
            hitSlop={6}
            accessibilityLabel="Search"
          >
            <Icon
              name="search"
              size={15}
              color={searchOpen || search.trim().length > 0 ? '#FFFFFF' : T.navy}
            />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setFilterSheetOpen(true)}
            style={[styles.headerIconBtn, activeFilterCount > 0 && styles.headerIconBtnActive]}
            activeOpacity={0.8}
            hitSlop={6}
            accessibilityLabel="Filter"
          >
            <Icon name="sliders" size={14} color={activeFilterCount > 0 ? '#FFFFFF' : T.navy} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleLoginClick} style={styles.floorLoginBtn} activeOpacity={0.82}>
            <Text style={styles.floorLoginText}>{t('Login')}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleRegister} style={styles.floorJoinBtn} activeOpacity={0.85}>
            <Text style={styles.floorJoinText}>{t('Register')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Compact English / తెలుగు / हिन्दी Language Switcher Bar (matching SarwaMart Web Portal) */}
      <View style={styles.langBarWrap}>
        <View style={styles.langBarLeft}>
          <Icon name="globe" size={13} color={T.text3} />
          <Text style={styles.langBarLabel}>{t('Language')}</Text>
        </View>
        <LanguageSwitcher />
      </View>

      {/* Optional Expandable Search Box (Zero-Typing by Default) */}
      {searchOpen && (
        <View style={styles.expandableSearchWrap}>
          <View style={styles.expandableSearchBox}>
            <Icon name="search" size={14} color={T.navy} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search Rohu, Vannamei, Kakinada..."
              placeholderTextColor={T.text3}
              style={styles.expandableSearchInput}
              autoFocus
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={6}>
                <Text style={styles.clearText}>✕</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      )}

      {/* 2. Main Scrollable Canvas (Real Seafood Banner Below Logo -> Species Stories -> Role Tiles -> Carousels) */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.storyScrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={T.navy}
            colors={[T.navy]}
          />
        }
      >
        {/* Real Multi-Species Sea Food & Aqua Food Photo Banner directly below Logo */}
        <View style={styles.photoBannerSection}>
          <TouchableOpacity
            onPress={handleRegister}
            style={styles.photoBannerCard}
            activeOpacity={0.92}
          >
            <Image
              source={MARKET_BANNERS[bannerIndex].image}
              style={styles.photoBannerImg}
              resizeMode="cover"
            />
            <LinearGradient
              colors={['rgba(10,29,55,0.88)', 'rgba(10,58,130,0.58)', 'rgba(10,29,55,0.2)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.photoBannerScrim}
            />
            <View style={styles.photoBannerOverlay}>
              <View style={styles.photoBannerTagPill}>
                <Text style={styles.photoBannerTagText}>
                  {t(MARKET_BANNERS[bannerIndex].tag)}
                </Text>
              </View>
              <Text style={styles.photoBannerTitle} numberOfLines={1}>
                {t(MARKET_BANNERS[bannerIndex].title)}
              </Text>
              <Text style={styles.photoBannerSub} numberOfLines={1}>
                {t(MARKET_BANNERS[bannerIndex].subtitle)}
              </Text>
              <View style={styles.photoBannerFooterRow}>
                <View style={styles.photoBannerCtaPill}>
                  <Text style={styles.photoBannerCtaText}>
                    {t(MARKET_BANNERS[bannerIndex].cta)}
                  </Text>
                </View>
                <View style={styles.photoBannerDots}>
                  {MARKET_BANNERS.map((b, idx) => (
                    <TouchableOpacity
                      key={b.id}
                      onPress={() => setBannerIndex(idx)}
                      hitSlop={8}
                    >
                      <View
                        style={[
                          styles.photoBannerDot,
                          idx === bannerIndex && styles.photoBannerDotActive,
                        ]}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {/* Visual Photo Species Story Circles (Zero-Typing Discovery!) */}
        <View style={styles.storiesStrip}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.storiesRow}
          >
            {/* "All" Story Circle */}
            <TouchableOpacity
              onPress={() => {
                setSelectedCategoryId(null);
                setSelectedSubcategoryName(null);
              }}
              style={styles.storyCircleItem}
              activeOpacity={0.85}
            >
              {!selectedCategoryId ? (
                <LinearGradient
                  colors={['#0A3A82', '#FFA000']}
                  start={{ x: 0, y: 1 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.storyRingActive}
                >
                  <View style={styles.storyAllInner}>
                    <Text style={styles.storyAllEmoji}>🌊</Text>
                  </View>
                </LinearGradient>
              ) : (
                <View style={styles.storyRingIdle}>
                  <View style={styles.storyAllInner}>
                    <Text style={styles.storyAllEmoji}>🌊</Text>
                  </View>
                </View>
              )}
              <Text
                style={[styles.storyLabel, !selectedCategoryId && styles.storyLabelActive]}
                numberOfLines={1}
              >
                {t('All')}
              </Text>
            </TouchableOpacity>

            {/* Species Photo Circles */}
            {storyItems.map(cat => {
              const isActive = !cat._isFallback && selectedCategoryId === cat.id;
              const localPhoto = getSpeciesPhoto(cat.name);

              const innerCircle = localPhoto ? (
                <Image source={localPhoto} style={styles.storyPhoto} resizeMode="cover" />
              ) : (
                <View style={styles.storyEmojiInner}>
                  <Text style={styles.storyAllEmoji}>{productIcon(cat.name)}</Text>
                </View>
              );

              return (
                <TouchableOpacity
                  key={cat.id || cat.name}
                  onPress={() => {
                    if (cat._isFallback) {
                      setSearch(prev => (prev.toLowerCase() === cat.name.toLowerCase() ? '' : cat.name));
                      return;
                    }
                    setSelectedCategoryId(isActive ? null : cat.id);
                    setSelectedSubcategoryName(null);
                  }}
                  style={styles.storyCircleItem}
                  activeOpacity={0.85}
                >
                  {isActive ? (
                    <LinearGradient
                      colors={['#0A3A82', '#FFA000']}
                      start={{ x: 0, y: 1 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.storyRingActive}
                    >
                      {innerCircle}
                    </LinearGradient>
                  ) : (
                    <View style={styles.storyRingIdle}>{innerCircle}</View>
                  )}
                  <Text
                    style={[styles.storyLabel, isActive && styles.storyLabelActive]}
                    numberOfLines={1}
                  >
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Sub-species chips strip if selected category has subcategories */}
          {selectedCategoryObj && activeSubcategories.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.storySubRow}
            >
              <TouchableOpacity
                onPress={() => setSelectedSubcategoryName(null)}
                style={[styles.subChip, !selectedSubcategoryName && styles.subChipActive]}
              >
                <Text style={[styles.subChipText, !selectedSubcategoryName && styles.subChipTextActive]}>
                  All {selectedCategoryObj.name}
                </Text>
              </TouchableOpacity>
              {activeSubcategories.map((sub: any) => {
                const subName = typeof sub === 'string' ? sub : sub.name;
                const isSel = selectedSubcategoryName?.toLowerCase() === subName.toLowerCase();
                return (
                  <TouchableOpacity
                    key={subName}
                    onPress={() => setSelectedSubcategoryName(isSel ? null : subName)}
                    style={[styles.subChip, isSel && styles.subChipActive]}
                  >
                    <Text style={[styles.subChipText, isSel && styles.subChipTextActive]}>{subName}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* Dual Role Action Tiles (Hero + Instant Feed Prioritizer) */}
        <View style={styles.roleTilesRow}>
          <TouchableOpacity
            onPress={() => setActiveRoleTile('buy')}
            style={[
              styles.roleTile,
              activeRoleTile === 'buy' ? styles.roleTileBuyActive : styles.roleTileBuyIdle,
            ]}
            activeOpacity={0.88}
          >
            <View style={styles.roleTileTopRow}>
              <Text
                style={[
                  styles.roleTileEyebrow,
                  activeRoleTile === 'buy' ? styles.roleTileTextLightMuted : { color: T.navy },
                ]}
              >
                {t("I'M BUYING")}
              </Text>
              <View
                style={[
                  styles.roleTileBadge,
                  activeRoleTile === 'buy'
                    ? { backgroundColor: 'rgba(255,255,255,0.2)' }
                    : { backgroundColor: `${T.navy}14` },
                ]}
              >
                <Text
                  style={[
                    styles.roleTileBadgeText,
                    activeRoleTile === 'buy' ? { color: '#FFFFFF' } : { color: T.navy },
                  ]}
                >
                  {filteredItems.length} {t('Live')}
                </Text>
              </View>
            </View>
            <Text
              style={[
                styles.roleTileTitle,
                activeRoleTile === 'buy' ? { color: '#FFFFFF' } : { color: T.navy },
              ]}
            >
              {t('Fresh Catch')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveRoleTile('sell')}
            style={[
              styles.roleTile,
              activeRoleTile === 'sell' ? styles.roleTileSellActive : styles.roleTileSellIdle,
            ]}
            activeOpacity={0.88}
          >
            <View style={styles.roleTileTopRow}>
              <Text
                style={[
                  styles.roleTileEyebrow,
                  activeRoleTile === 'sell' ? styles.roleTileTextLightMuted : { color: '#B45309' },
                ]}
              >
                {t("I'M SELLING")}
              </Text>
              <View
                style={[
                  styles.roleTileBadge,
                  activeRoleTile === 'sell'
                    ? { backgroundColor: 'rgba(255,255,255,0.22)' }
                    : { backgroundColor: `${T.amber}26` },
                ]}
              >
                <Text
                  style={[
                    styles.roleTileBadgeText,
                    activeRoleTile === 'sell' ? { color: '#FFFFFF' } : { color: '#92400E' },
                  ]}
                >
                  {filteredRequests.length} {t('Open')}
                </Text>
              </View>
            </View>
            <Text
              style={[
                styles.roleTileTitle,
                activeRoleTile === 'sell' ? { color: '#FFFFFF' } : { color: '#92400E' },
              ]}
            >
              {t('Buyer Orders')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Active Product Line Pill (only if Sea Food / Aqua Food selected) */}
        {selectedProductLine !== 'All' && (
          <View style={styles.activeLineBanner}>
            <Text style={styles.activeLineBannerText}>
              Showing {selectedProductLine} only
            </Text>
            <TouchableOpacity onPress={() => setSelectedProductLine('All')} hitSlop={6}>
              <Text style={styles.activeLineResetText}>Show All Lines ✕</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Dual Stream Ordered by Selected Role Tile */}
        {activeRoleTile === 'buy' ? (
          <>
            {listingsSection}
            {requestsSection}
          </>
        ) : (
          <>
            {requestsSection}
            {listingsSection}
          </>
        )}

        <Text style={styles.versionTagText}>SarwaMart {APP_VERSION_LABEL}</Text>
      </ScrollView>

      {/* 4. Compact Gradient Bottom CTA */}
      <View style={styles.storyBottomBar}>
        <TouchableOpacity onPress={handleRegister} activeOpacity={0.9}>
          <LinearGradient
            colors={['#0A3A82', '#144FA4']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.storyBottomCta}
          >
            <Text style={styles.storyBottomCtaText}>
              {t('Join SarwaMart Free — Start Trading →')}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Filter Bottom Sheet Modal */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setFilterSheetOpen(false)}
            activeOpacity={1}
          />
          <View style={styles.filterSheetPanel}>
          <View style={styles.handle} />
          <View style={styles.filterSheetHeader}>
            <Text style={styles.filterSheetTitle}>{t('Filter Marketplace')}</Text>
            <TouchableOpacity onPress={resetAllFilters} hitSlop={8}>
              <Text style={styles.filterSheetReset}>{t('Reset All')}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.filterSectionGroup}>
            <Text style={styles.filterGroupLabel}>PRODUCT LINE</Text>
            <View style={styles.filterLineRow}>
              {(['All', 'Sea Food', 'Aqua Food'] as const).map(line => {
                const active = selectedProductLine === line;
                return (
                  <TouchableOpacity
                    key={line}
                    onPress={() => {
                      setSelectedProductLine(line);
                      setSelectedCategoryId(null);
                      setSelectedSubcategoryName(null);
                    }}
                    style={[styles.sheetLineChip, active && styles.sheetLineChipActive]}
                    activeOpacity={0.85}
                  >
                    <Icon
                      name={line === 'Sea Food' ? 'anchor' : line === 'Aqua Food' ? 'droplet' : 'package'}
                      size={13}
                      color={active ? '#FFFFFF' : T.navy}
                    />
                    <Text style={[styles.sheetLineChipText, active && styles.sheetLineChipTextActive]}>
                      {line === 'All' ? 'All Lines' : line}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {visibleCategories.length > 0 && (
            <View style={styles.filterSectionGroup}>
              <Text style={styles.filterGroupLabel}>SPECIES / CATEGORY</Text>
              <View style={styles.sheetWrapChips}>
                <TouchableOpacity
                  onPress={() => {
                    setSelectedCategoryId(null);
                    setSelectedSubcategoryName(null);
                  }}
                  style={[styles.sheetCatChip, !selectedCategoryId && styles.sheetCatChipActive]}
                >
                  <Text style={[styles.sheetCatChipText, !selectedCategoryId && styles.sheetCatChipTextActive]}>
                    🌊 All
                  </Text>
                </TouchableOpacity>
                {visibleCategories.map(cat => {
                  const active = selectedCategoryId === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id || cat.name}
                      onPress={() => {
                        setSelectedCategoryId(active ? null : cat.id);
                        setSelectedSubcategoryName(null);
                      }}
                      style={[styles.sheetCatChip, active && styles.sheetCatChipActive]}
                    >
                      <Text style={[styles.sheetCatChipText, active && styles.sheetCatChipTextActive]}>
                        {productIcon(cat.name)} {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <TouchableOpacity
            onPress={() => setFilterSheetOpen(false)}
            style={styles.applyFilterBtn}
            activeOpacity={0.88}
          >
            <Text style={styles.applyFilterBtnText}>
              Show {filteredItems.length + filteredRequests.length} Matching Deals
            </Text>
          </TouchableOpacity>
        </View>
        </View>
      </Modal>

      {/* Register Action Prompt Modal Sheet */}
      <RegisterPrompt
        open={promptOpen}
        onClose={() => setPromptOpen(false)}
        onRegister={handleRegister}
        onLogin={handleLoginClick}
        action={promptAction}
      />

      {/* Login Bottom Sheet Drawer Modal */}
      <LoginBottomSheet
        open={loginSheetOpen}
        onClose={() => setLoginSheetOpen(false)}
        onPerformPINLogin={handlePINLoginSubmit}
        onRegister={handleRegister}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },

  // 1. Clean White Brand Header (Logo Only)
  storyHeader: {
    height: 54,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  langBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  langBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  langBarLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: T.text3,
  },
  headerRightGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: `${T.navy}0E`,
    borderWidth: 1,
    borderColor: `${T.navy}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtnActive: {
    backgroundColor: T.navy,
    borderColor: T.navy,
  },
  floorLoginBtn: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: T.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floorLoginText: { color: T.navy, fontSize: 12, fontWeight: '800' },
  floorJoinBtn: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: T.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floorJoinText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },

  expandableSearchWrap: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  expandableSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 36,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  expandableSearchInput: { flex: 1, fontSize: 12.5, color: T.text1, paddingVertical: 0 },
  clearText: { color: T.text3, fontSize: 14, paddingHorizontal: 2 },

  // 2. Visual Species Story Circles
  storiesStrip: {
    backgroundColor: '#FFFFFF',
    paddingTop: 8,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  storiesRow: {
    paddingHorizontal: 14,
    gap: 14,
    alignItems: 'center',
  },
  storyCircleItem: {
    alignItems: 'center',
    width: 60,
    gap: 4,
  },
  storyRingActive: {
    width: 56,
    height: 56,
    borderRadius: 28,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyRingIdle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    padding: 2,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyPhoto: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  storyAllInner: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    backgroundColor: '#EFF6FF',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyEmojiInner: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyAllEmoji: { fontSize: 22 },
  storyLabel: { fontSize: 11, fontWeight: '600', color: '#475569' },
  storyLabelActive: { fontWeight: '800', color: T.navy },
  storySubRow: { paddingHorizontal: 14, paddingTop: 8, gap: 6 },

  // 3. Scrollable Main Canvas & Dual Role Action Tiles
  storyScrollContent: { paddingTop: 10, paddingBottom: 24, gap: 12 },
  roleTilesRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 10,
  },
  roleTile: {
    flex: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 2,
    gap: 4,
  },
  roleTileBuyActive: {
    backgroundColor: T.navy,
    borderColor: T.navy,
    shadowColor: T.navy,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  roleTileBuyIdle: {
    backgroundColor: '#FFFFFF',
    borderColor: '#CBD5E1',
  },
  roleTileSellActive: {
    backgroundColor: T.amber,
    borderColor: T.amber,
    shadowColor: T.amber,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  roleTileSellIdle: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  roleTileTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  roleTileEyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  roleTileTextLightMuted: { color: 'rgba(255,255,255,0.85)' },
  roleTileBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  roleTileBadgeText: { fontSize: 10.5, fontWeight: '900' },
  roleTileTitle: { fontSize: 15, fontWeight: '900' },

  activeLineBanner: {
    marginHorizontal: 14,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeLineBannerText: { fontSize: 11.5, fontWeight: '800', color: T.navy },
  activeLineResetText: { fontSize: 11, fontWeight: '800', color: T.navy },

  // Editorial Horizontal Carousels with Distinct Gradient Section Containers
  listingsGradientBox: {
    marginHorizontal: 10,
    borderRadius: 20,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  ordersGradientBox: {
    marginHorizontal: 10,
    borderRadius: 20,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  storySectionHeaderPadded: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  sectionTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  storySectionTitleNavy: { fontSize: 15, fontWeight: '900', color: T.navy },
  storySectionTitleAmber: { fontSize: 15, fontWeight: '900', color: '#B45309' },
  countPillNavy: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BFDBFE', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  countPillNavyText: { fontSize: 11, fontWeight: '800', color: T.navy },
  countPillAmber: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FDE68A', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  countPillAmberText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  storyHeaderRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  storyVerifiedTag: { fontSize: 12, fontWeight: '800', color: T.navy },
  storyQuoteTag: { fontSize: 12, fontWeight: '800', color: '#B45309' },

  carouselScrollRow: { paddingHorizontal: 12, gap: 12, paddingBottom: 2 },

  editorialLotCard: {
    width: 212,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  editorialOrderCard: {
    width: 218,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
    overflow: 'hidden',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 3,
  },
  editorialOrderTopBar: { height: 3.5, backgroundColor: T.amber },
  editorialImgBox: {
    height: 104,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  editorialOrderImgBox: {
    height: 92,
    backgroundColor: '#FFFBEB',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  editorialImg: { width: '100%', height: '100%' },
  editorialFallbackEmoji: { fontSize: 42 },
  editorialVerifiedBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: T.green,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  editorialDemandBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: T.amber,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  editorialBadgeText: { fontSize: 9.5, fontWeight: '800', color: '#FFFFFF' },
  editorialTimerChip: {
    position: 'absolute',
    bottom: 7,
    left: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.16,
    shadowRadius: 3,
    elevation: 2,
  },
  editorialCardBody: { padding: 11, gap: 4 },
  editorialCardTitle: { fontSize: 13.5, fontWeight: '900', color: T.text1 },
  editorialCardMeta: { fontSize: 11, fontWeight: '600', color: T.text2 },
  expiryDateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  expiryDateText: { fontSize: 11, fontWeight: '700', color: '#B45309', flex: 1 },
  editorialCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  editorialPriceNavy: { fontSize: 12.5, fontWeight: '900', color: T.navy },
  editorialPriceAmber: { fontSize: 13, fontWeight: '900', color: '#D97706' },
  editorialSubCaption: { fontSize: 10, fontWeight: '600', color: T.text3 },
  editorialBidBtn: {
    backgroundColor: T.amber,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 9,
  },
  editorialQuoteBtn: {
    backgroundColor: T.navy,
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: 9,
  },
  editorialBidBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },

  placeholderCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 14 },
  loaderContainer: { flexDirection: 'row', paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 12, color: T.text2 },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emptyTextCol: { flex: 1, gap: 2 },
  emptyIconCircle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  emptyIconText: { fontSize: 19 },
  emptyTitle: { fontSize: 13.5, fontWeight: '800', color: T.text1 },
  emptySub: { fontSize: 11, color: T.text2, lineHeight: 15 },
  refreshBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  refreshBtnText: { fontSize: 11, fontWeight: '700' },

  // Real Multi-Species Seafood & AquaFood Image Banner
  photoBannerSection: { paddingHorizontal: 14 },
  photoBannerCard: {
    height: 118,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0A3A82',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 4,
  },
  photoBannerImg: { width: '100%', height: '100%' },
  photoBannerScrim: { ...StyleSheet.absoluteFillObject },
  photoBannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: 13,
    paddingVertical: 10,
    justifyContent: 'space-between',
  },
  photoBannerTagPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,160,0,0.92)',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  photoBannerTagText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  photoBannerTitle: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '900', lineHeight: 19, maxWidth: '88%' },
  photoBannerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 11, fontWeight: '600', lineHeight: 14, maxWidth: '90%' },
  photoBannerFooterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  photoBannerCtaPill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  photoBannerCtaText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  photoBannerDots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  photoBannerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.45)' },
  photoBannerDotActive: { width: 18, backgroundColor: '#FFFFFF' },
  versionTagText: { textAlign: 'center', fontSize: 11, fontWeight: '700', color: T.text3, marginTop: 4 },

  // 4. Compact Gradient Bottom CTA
  storyBottomBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  storyBottomCta: {
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyBottomCtaText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },

  // Filter Bottom Sheet Modal Styles
  filterSheetPanel: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 16,
  },
  filterSheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterSheetTitle: { fontSize: 17, fontWeight: '900', color: T.text1 },
  filterSheetReset: { fontSize: 12.5, fontWeight: '800', color: T.navy },
  filterSectionGroup: { gap: 8 },
  filterGroupLabel: { fontSize: 10.5, fontWeight: '800', color: T.text3, letterSpacing: 0.6 },
  filterLineRow: { flexDirection: 'row', gap: 8 },
  sheetLineChip: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sheetLineChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  sheetLineChipText: { fontSize: 12, fontWeight: '700', color: T.navy },
  sheetLineChipTextActive: { color: '#FFFFFF', fontWeight: '800' },
  sheetWrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetCatChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  sheetCatChipActive: { backgroundColor: T.amber, borderColor: T.amber },
  sheetCatChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  sheetCatChipTextActive: { color: '#FFFFFF', fontWeight: '800' },
  subChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1' },
  subChipActive: { backgroundColor: T.amber, borderColor: T.amber },
  subChipText: { fontSize: 11.5, fontWeight: '700', color: T.text2 },
  subChipTextActive: { color: '#FFFFFF', fontWeight: '800' },
  applyFilterBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: T.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  applyFilterBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 29, 55, 0.5)',
    justifyContent: 'flex-end',
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: T.hairline },
  promptSheetOuter: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 12,
  },
  promptNavyHeader: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 14,
  },
  promptHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  promptHeroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(252,211,77,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  promptTitleCol: {
    flex: 1,
    gap: 3,
  },
  promptHeroTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  promptHeroSub: {
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.82)',
    lineHeight: 18,
    fontWeight: '500',
  },
  promptSheetBody: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    gap: 12,
    backgroundColor: '#FFFFFF',
  },
  promptGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 4,
  },
  promptTile: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 10,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  promptTileIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promptTileTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: T.text1,
  },
  promptTileSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: T.text3,
    marginTop: 1,
  },
  promptPrimaryWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  promptPrimaryBtn: {
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  promptPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.1,
  },
  promptSecondaryBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  promptSecondaryText: {
    color: T.navy,
    fontSize: 14,
    fontWeight: '800',
  },
  browseBtn: { paddingVertical: 6, alignItems: 'center' },
  browseBtnText: { color: T.text3, fontSize: 13, fontWeight: '700' },

  // Redesigned PIN Login Bottom Sheet Styles
  loginSheetOuter: {
    backgroundColor: '#FFFFFF',
    maxHeight: '94%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 12,
  },
  loginNavyHeader: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 12,
  },
  loginHandleLight: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.38)',
    alignSelf: 'center',
  },
  loginTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  loginCloseGlassBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginTitleBlock: { flex: 1, gap: 3 },
  loginEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FCD34D',
    letterSpacing: 1,
  },
  loginSheetTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  loginSheetSub: {
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.84)',
    lineHeight: 17,
  },

  loginSheetBody: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
    gap: 14,
  },
  errorBannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: { flex: 1, color: '#DC2626', fontSize: 12.5, fontWeight: '700', lineHeight: 17 },

  inputFieldGroup: { gap: 7 },
  labelWithCheckRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldLabelText: { fontSize: 11, fontWeight: '800', color: T.text2, letterSpacing: 0.7 },
  validMiniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  checkText: { fontSize: 11, fontWeight: '800', color: T.green },
  digitCounterText: { fontSize: 11, fontWeight: '700', color: T.text3 },

  loginPhoneCapsule: {
    height: 54,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 10,
  },
  loginPhoneCapsuleFocused: {
    borderColor: T.navy,
    backgroundColor: '#FFFFFF',
  },
  loginPhoneCapsuleValid: {
    borderColor: T.green,
    backgroundColor: '#FFFFFF',
  },
  flagPill: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagText: { fontSize: 13.5, fontWeight: '800', color: T.navy },
  loginPhoneInput: {
    flex: 1,
    fontSize: 16.5,
    fontWeight: '800',
    color: T.text1,
    letterSpacing: 0.4,
    paddingVertical: 0,
  },
  loginClearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  pinLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pinRightControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  showPinPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  showPinPillText: { fontSize: 11, fontWeight: '800', color: T.navy },
  pinCountText: { fontSize: 11.5, fontWeight: '800', color: T.navy },
  pinBoxesRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 7, marginTop: 2 },
  pinSquareBox: {
    flex: 1,
    height: 52,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    textAlign: 'center',
    fontSize: 21,
    fontWeight: '900',
    color: T.navy,
    paddingVertical: 0,
  },
  pinSquareBoxFocused: {
    borderColor: T.amber,
    borderWidth: 2,
    backgroundColor: '#FFFBEB',
  },
  pinSquareBoxFilled: {
    borderColor: T.navy,
    backgroundColor: '#EFF6FF',
  },
  pinSquareBoxError: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },

  statusGuidanceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusGuidanceBoxReady: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  statusGuidanceText: { flex: 1, fontSize: 12, fontWeight: '700', color: T.text3 },
  statusGuidanceTextReady: { color: T.green },

  loginActionBtnWrap: {
    borderRadius: 15,
    overflow: 'hidden',
    marginTop: 2,
    shadowColor: '#E58E00',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
  },
  loginActionBtnDisabledWrap: { shadowOpacity: 0, elevation: 0 },
  loginActionBtn: { height: 54, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  loginBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loginActionBtnTextEnabled: { fontSize: 15.5, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.2 },

  createAccountLinkBtn: {
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 2,
  },
  createAccountLinkText: { fontSize: 13.5, fontWeight: '600', color: T.text2 },
  createAccountAccent: { fontWeight: '900', color: '#D97706' },
});
