import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  BackHandler,
  StatusBar,
  Keyboard,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import LinearGradient from "react-native-linear-gradient";
import { Logo } from '../../components/ui/Logo';
import { Icon } from '../../components/ui/Icon';
import { T } from '../../constants/tokens';
import { useI18n } from '../../constants/i18n';
import { useAppStore } from '../../store/appStore';
import { useRegistrationStore } from '../../store/registrationStore';
import {
  isAquaProductType,
  registrationService,
  sameGuid,
} from '../../services/registrationService';
import { RoleStep } from './steps/RoleStep';
import { AccountTypeStep } from './steps/AccountTypeStep';
import { ProfileStep } from './steps/ProfileStep';
import { BranchStep } from './steps/BranchStep';
import { OperationsStep } from './steps/OperationsStep';
import { ProductFocusStep } from './steps/ProductFocusStep';
import { ReviewStep } from './steps/ReviewStep';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { FormScreenSkeleton, SkeletonBox } from '../../components/ui/Skeleton';

const STEP_META = [
  {
    step: 1,
    label: 'Trading Role',
    title: 'How will you use SarwaMart?',
    subtitle: 'Choose your trading role. You can talk to our team later if you need both.',
  },
  {
    step: 2,
    label: 'Account Type',
    title: 'Tell us about your business',
    subtitle: 'This helps our team verify your account the right way.',
  },
  {
    step: 3,
    label: 'Profile',
    title: 'Your contact details',
    subtitle: 'We use these to reach you and to verify your registration.',
  },
  {
    step: 4,
    label: 'Branch',
    title: 'Sawramart Nearest Branch',
    subtitle: 'Your branch officer handles your onboarding and trades.',
  },
  {
    step: 5,
    label: 'Operations',
    title: 'What you trade and where',
    subtitle:
      'Your product type and operating locations help us match you with the right partners.',
  },
  {
    step: 6,
    label: 'Product Focus',
    title: 'Pick your product focus',
    subtitle: 'Pick your product focus.',
  },
  {
    step: 7,
    label: 'Review & Submit',
    title: 'Review your application',
    subtitle: 'Check everything below, then submit for verification.',
  },
];

export interface BusinessProfileScreenProps {
  navigation: any;
  route: any;
  forcedInitialStep?: number;
}

export const BusinessProfileScreen: React.FC<BusinessProfileScreenProps> = ({
  navigation,
  route,
  forcedInitialStep,
}) => {
  const { tr } = useI18n();
  const {
    token: storeToken,
    registeredPhone,
    user,
    apiBaseUrl,
    setRole: setAppRole,
    setUser: setAppUser,
    setRegisteredPhone,
    setRegistrationStatus,
    logout,
  } = useAppStore();

  const reg = useRegistrationStore();

  const tokenFromParams = route?.params?.token;
  const phoneFromParams = route?.params?.phone;
  const stepFromParams = forcedInitialStep || route?.params?.initialStep;

  const [activeToken, setActiveToken] = useState<string | null>(
    tokenFromParams || storeToken || null
  );
  const [mobileNumber, setMobileNumber] = useState<string>(
    phoneFromParams ||
      registeredPhone ||
      user?.phoneNumber ||
      user?.phone ||
      user?.mobile ||
      ''
  );

  // Loading & error states for master data
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [rolesError, setRolesError] = useState('');
  const [loadingStates, setLoadingStates] = useState(false);
  const [statesError, setStatesError] = useState('');
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [branchesError, setBranchesError] = useState('');
  const [loadingProductTypes, setLoadingProductTypes] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingSupplyLocations, setLoadingSupplyLocations] = useState(false);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [categoriesError, setCategoriesError] = useState('');

  // Saving / submitting & step error banner
  const [saving, setSaving] = useState(false);
  const [stepError, setStepError] = useState('');

  const resolveToken = useCallback(async () => {
    const tok =
      tokenFromParams ||
      storeToken ||
      (await AsyncStorage.getItem('sm_access_token')) ||
      (await AsyncStorage.getItem('sm_auth_token'));
    if (tok) setActiveToken(tok);
    return tok;
  }, [tokenFromParams, storeToken]);

  const loadRolesAndProductTypes = useCallback(
    async (tok?: string | null) => {
      setLoadingRoles(true);
      setLoadingProductTypes(true);
      setRolesError('');
      try {
        const [rolesList, ptList] = await Promise.all([
          registrationService.fetchRoles(apiBaseUrl, tok),
          registrationService.fetchProductTypes(apiBaseUrl, tok).catch(() => []),
        ]);
        reg.setMasterRoles(rolesList);
        if (ptList.length > 0) {
          reg.setMasterProductTypes(ptList);
        }
      } catch (err: any) {
        setRolesError(err?.message || 'Unable to load roles.');
      } finally {
        setLoadingRoles(false);
        setLoadingProductTypes(false);
      }
    },
    [apiBaseUrl]
  );

  const loadStates = useCallback(
    async (tok?: string | null) => {
      setLoadingStates(true);
      setStatesError('');
      try {
        const statesList = await registrationService.fetchStates(apiBaseUrl, tok);
        reg.setMasterStates(statesList);
      } catch (err: any) {
        setStatesError(err?.message || 'Unable to load states.');
      } finally {
        setLoadingStates(false);
      }
    },
    [apiBaseUrl]
  );

  const loadBranches = useCallback(
    async (tok?: string | null) => {
      setLoadingBranches(true);
      setBranchesError('');
      try {
        const branchesList = await registrationService.fetchBranches(apiBaseUrl, tok);
        reg.setMasterBranches(branchesList);
      } catch (err: any) {
        setBranchesError(
          err?.message || 'Unable to load operational branches. Please go back and try again.'
        );
      } finally {
        setLoadingBranches(false);
      }
    },
    [apiBaseUrl]
  );

  const loadDistricts = useCallback(
    async (tok?: string | null) => {
      setLoadingDistricts(true);
      try {
        const districtsList = await registrationService.fetchDistricts(apiBaseUrl, tok);
        reg.setMasterDistricts(districtsList);
      } catch (err) {
        console.warn('Error loading districts:', err);
      } finally {
        setLoadingDistricts(false);
      }
    },
    [apiBaseUrl]
  );

  const loadSupplyLocations = useCallback(
    async (tok?: string | null) => {
      setLoadingSupplyLocations(true);
      try {
        const [portsList, farmsList] = await Promise.all([
          registrationService.fetchCoastalPorts(apiBaseUrl, tok).catch(() => []),
          registrationService.fetchInlandAquaFarms(apiBaseUrl, tok).catch(() => []),
        ]);
        reg.setMasterCoastalPorts(portsList);
        reg.setMasterInlandAquaFarms(farmsList);
      } catch (err) {
        console.warn('Error loading coastal ports / aqua farms:', err);
      } finally {
        setLoadingSupplyLocations(false);
      }
    },
    [apiBaseUrl]
  );

  const loadCategoriesForProductType = useCallback(
    async (productTypeId: string, tok?: string | null) => {
      setLoadingCategories(true);
      setCategoriesError('');
      try {
        const cats = await registrationService.fetchCategories(
          apiBaseUrl,
          tok,
          productTypeId
        );
        reg.setMasterCategories(cats);
      } catch (err: any) {
        setCategoriesError(
          err?.message || 'Unable to load product categories. Please go back and try again.'
        );
      } finally {
        setLoadingCategories(false);
      }
    },
    [apiBaseUrl]
  );

  // Initial mount: load local draft, mobile number, master data, and /registration/status
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      setLoadingInit(true);
      const tok = await resolveToken();
      const savedPhone =
        phoneFromParams ||
        registeredPhone ||
        user?.phoneNumber ||
        user?.phone ||
        user?.mobile ||
        (await AsyncStorage.getItem('sm_registered_phone')) ||
        '';
      if (mounted && savedPhone) {
        setMobileNumber(String(savedPhone));
        setRegisteredPhone(String(savedPhone));
      }

      // Prefill email if user account already has one
      if (user?.email && !reg.email) {
        reg.setProfileField('email', user.email);
      }

      const userKey = user?.id || String(savedPhone || '');
      await reg.loadDraft(userKey);

      // Load Roles, ProductTypes, and States on screen open (§3.3)
      loadRolesAndProductTypes(tok);
      loadStates(tok);

      // Call GET /registration/status (§4)
      if (tok) {
        try {
          const [statusRes, profileRes] = await Promise.all([
            registrationService.fetchRegistrationStatus(apiBaseUrl, tok),
            registrationService.fetchRegistrationProfile(apiBaseUrl, tok),
          ]);
          if (mounted && statusRes) {
            const apiPhone =
              statusRes?.phone ||
              statusRes?.phoneNumber ||
              statusRes?.mobileNumber ||
              profileRes?.phone ||
              profileRes?.phoneNumber;
            if (apiPhone && !savedPhone) {
              setMobileNumber(String(apiPhone));
              setRegisteredPhone(String(apiPhone));
            }

            if (
              statusRes.isLocked ||
              String(statusRes.status || '').toLowerCase() === 'underreview'
            ) {
              setRegistrationStatus('UnderReview');
              navigation.reset({ index: 0, routes: [{ name: 'UnderReview' }] });
              return;
            }
            if (String(statusRes.status || '').toLowerCase() === 'active') {
              setRegistrationStatus('Active');
              const targetRole =
                String(statusRes.role || '').toLowerCase() === 'buyer'
                  ? 'BuyerTabs'
                  : 'SellerTabs';
              navigation.reset({ index: 0, routes: [{ name: targetRole }] });
              return;
            }
            reg.applyStatusResponse(statusRes, profileRes);
          }
        } catch (err) {
          console.warn('Error fetching registration status on open:', err);
        }
      }

      if (mounted && stepFromParams) {
        reg.setStep(stepFromParams);
      }

      if (mounted) {
        setLoadingInit(false);
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, []);

  // Load step-specific master data when entering steps 4, 5, 6 (§3.3)
  useEffect(() => {
    setStepError('');
    const syncStepData = async () => {
      const tok = activeToken || (await resolveToken());
      if (reg.currentStep === 4) {
        loadBranches(tok);
      } else if (reg.currentStep === 5) {
        if (reg.productTypes.length === 0) {
          loadRolesAndProductTypes(tok);
        }
        if (reg.states.length === 0) {
          loadStates(tok);
        }
        loadDistricts(tok);
        loadSupplyLocations(tok);
      } else if (reg.currentStep === 6) {
        loadCategoriesForProductType(reg.productTypeId, tok);
      }
    };
    syncStepData();
  }, [reg.currentStep, reg.productTypeId]);

  // Prompt before leaving on step 1 (§3.1)
  const confirmLeaveRegistration = useCallback(() => {
    if (Platform.OS === 'web') {
      navigation.reset({ index: 0, routes: [{ name: 'PublicLanding' }] });
      return;
    }
    Alert.alert(
      'Leave registration?',
      'Leave registration? Your saved steps are kept.',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () => {
            navigation.reset({ index: 0, routes: [{ name: 'PublicLanding' }] });
          },
        },
      ]
    );
  }, [navigation]);

  const handleBack = useCallback(() => {
    if (saving) return;
    setStepError('');
    if (reg.currentStep > 1) {
      reg.setStep(reg.currentStep - 1);
    } else {
      confirmLeaveRegistration();
    }
  }, [saving, reg.currentStep, confirmLeaveRegistration]);

  // Hardware back handler
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack]);

  // Handle API error status codes (§3.2)
  const handleFailureResponse = (
    status: number,
    errorMsg: string | undefined,
    reloadFn?: () => void
  ) => {
    const msg = errorMsg || 'Something went wrong. Please try again.';
    if (status === 401) {
      setStepError('Your session has expired. Please sign in again.');
      navigation.reset({ index: 0, routes: [{ name: 'MobileEntry', params: { mode: 'register' } }] });
      return;
    }
    if (status === 404 && reloadFn) {
      reloadFn();
    }
    if (
      status === 409 &&
      /under review|locked|already submitted/i.test(msg)
    ) {
      setRegistrationStatus('UnderReview');
      navigation.reset({ index: 0, routes: [{ name: 'UnderReview' }] });
      return;
    }
    setStepError(msg);
  };

  // Validate and save the current step (§3.2 & §5)
  const handleContinueOrSubmit = async () => {
    if (saving) return;
    setStepError('');
    const tok = (await resolveToken()) || activeToken;
    const userKey = user?.id || mobileNumber || '';

    // STEP 1: Trading Role
    if (reg.currentStep === 1) {
      if (!reg.role) {
        setStepError(tr('Please choose whether you want to sell or buy.'));
        return;
      }
      setSaving(true);
      const res = await registrationService.saveRole(apiBaseUrl, tok, reg.role);
      setSaving(false);
      if (!res.ok) {
        handleFailureResponse(res.status, res.error);
        return;
      }
      setAppRole(reg.role === 'Buyer' ? 'buyer' : 'seller');
      reg.markStepCompleted(1);
      reg.setStep(2);
      await reg.saveDraft(userKey);
      return;
    }

    // STEP 2: Account Type
    if (reg.currentStep === 2) {
      setSaving(true);
      const res = await registrationService.saveAccountType(
        apiBaseUrl,
        tok,
        reg.accountType
      );
      setSaving(false);
      if (!res.ok) {
        handleFailureResponse(res.status, res.error);
        return;
      }
      reg.markStepCompleted(2);
      reg.setStep(3);
      await reg.saveDraft(userKey);
      return;
    }

    // STEP 3: Profile
    if (reg.currentStep === 3) {
      const trimmedName = reg.name.trim();
      const trimmedCity = reg.city.trim();
      const trimmedPin = reg.pincode.trim();
      const trimmedAddress = reg.address.trim();
      const trimmedEmail = reg.email.trim();

      // Client checks in exact order (§5 Step 3):
      if (!trimmedName || trimmedName.length < 2) {
        setStepError(tr('Full Name is required'));
        return;
      }
      if (!trimmedCity) {
        setStepError(tr('City is required'));
        return;
      }
      if (!/^\d{6}$/.test(trimmedPin)) {
        setStepError(tr('Please enter a valid 6-digit pincode'));
        return;
      }
      if (!trimmedAddress) {
        setStepError(tr('Address is required'));
        return;
      }
      if (!reg.stateId) {
        setStepError(tr('State selection is required'));
        return;
      }
      if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setStepError('Please enter a valid email address');
        return;
      }

      setSaving(true);
      const res = await registrationService.savePersonalDetails(apiBaseUrl, tok, {
        name: trimmedName,
        email: trimmedEmail.length > 0 ? trimmedEmail : null,
        stateId: reg.stateId,
        city: trimmedCity,
        pincode: trimmedPin,
        address: trimmedAddress,
      });
      setSaving(false);
      if (!res.ok) {
        handleFailureResponse(res.status, res.error, () => loadStates(tok));
        return;
      }
      reg.markStepCompleted(3);
      reg.setStep(4);
      await reg.saveDraft(userKey);
      return;
    }

    // STEP 4: Branch
    if (reg.currentStep === 4) {
      if (!reg.branchId) {
        setStepError(tr('Please select an operational branch'));
        return;
      }
      setSaving(true);
      const res = await registrationService.saveBranch(apiBaseUrl, tok, reg.branchId);
      setSaving(false);
      if (!res.ok) {
        handleFailureResponse(res.status, res.error, () => loadBranches(tok));
        return;
      }
      reg.markStepCompleted(4);
      reg.setStep(5);
      await reg.saveDraft(userKey);
      return;
    }

    // STEP 5: Operations
    if (reg.currentStep === 5) {
      const isSeller = reg.role !== 'Buyer';
      const isAqua = isAquaProductType(reg.productTypeName);

      // Client checks in exact order (§5 Step 5):
      if (!reg.productTypeId) {
        setStepError(tr('Please select the product type you trade in'));
        return;
      }
      if (reg.operatingStateIds.length === 0) {
        setStepError(tr('Please select at least one operating state'));
        return;
      }
      if (reg.operatingDistrictIds.length === 0) {
        setStepError(tr('Please select at least one operating district'));
        return;
      }
      const selectedMasterIds = isAqua
        ? reg.selectedInlandAquaFarmIds
        : reg.selectedCoastalPortIds;
      const totalSelectedLocations = selectedMasterIds.length + reg.supplyLocations.length;

      if (isSeller && totalSelectedLocations === 0) {
        setStepError(
          isAqua
            ? tr('Please select at least one of the inland aqua farms you trade from')
            : tr('Please select at least one of the coastal ports you trade from')
        );
        return;
      }

      const payload = {
        productTypeId: reg.productTypeId,
        operatingStateIds: reg.operatingStateIds,
        operatingDistrictIds: reg.operatingDistrictIds,
        coastalPortIds: isAqua ? [] : reg.selectedCoastalPortIds,
        inlandAquaFarmIds: isAqua ? reg.selectedInlandAquaFarmIds : [],
        newCoastalPorts: isAqua
          ? []
          : reg.supplyLocations.map(loc => ({
              name: loc.name.trim(),
              districtId: loc.districtId,
              city: loc.city.trim(),
              pincode: loc.pincode.trim(),
              comments: loc.comments.trim() ? loc.comments.trim() : null,
            })),
        newInlandAquaFarms: isAqua
          ? reg.supplyLocations.map(loc => ({
              name: loc.name.trim(),
              districtId: loc.districtId,
              addressLine1: loc.addressLine1.trim(),
              addressLine2: loc.addressLine2.trim() ? loc.addressLine2.trim() : null,
              city: loc.city.trim(),
              pincode: loc.pincode.trim(),
              comments: loc.comments.trim() ? loc.comments.trim() : null,
            }))
          : [],
      };

      setSaving(true);
      const res = await registrationService.saveOperations(apiBaseUrl, tok, payload);
      setSaving(false);
      if (!res.ok) {
        handleFailureResponse(res.status, res.error, () => loadDistricts(tok));
        return;
      }
      reg.markStepCompleted(5);
      reg.setStep(6);
      await reg.saveDraft(userKey);
      return;
    }

    // STEP 6: Product Focus
    if (reg.currentStep === 6) {
      if (reg.categoryIds.length === 0) {
        setStepError(tr('Please select at least one product category of interest'));
        return;
      }
      setSaving(true);
      const res = await registrationService.saveProducts(apiBaseUrl, tok, {
        categoryIds: reg.categoryIds,
        subcategoryIds: reg.subcategoryIds,
      });
      setSaving(false);
      if (!res.ok) {
        handleFailureResponse(res.status, res.error, () =>
          loadCategoriesForProductType(reg.productTypeId, tok)
        );
        return;
      }
      reg.markStepCompleted(6);
      reg.setStep(7);
      await reg.saveDraft(userKey);
      return;
    }

    // STEP 7: Review & Submit
    if (reg.currentStep === 7) {
      setSaving(true);
      const res = await registrationService.submitRegistration(apiBaseUrl, tok);
      setSaving(false);

      if (!res.ok) {
        if (res.status === 400 && res.error) {
          // If server says "Cannot submit. Please complete: Step N: ...", move to that step
          const stepMatch = res.error.match(/Step\s+([1-6])/i);
          if (stepMatch) {
            const missingStep = Number(stepMatch[1]);
            reg.setStep(missingStep);
          }
          setStepError(res.error);
          return;
        }
        handleFailureResponse(res.status, res.error);
        return;
      }

      // §5 Step 7 On success:
      // 1. Set local registrationStatus to UnderReview
      setRegistrationStatus('UnderReview');
      // 2. Store name, role and branch in appStore
      const finalRole = reg.role === 'Buyer' ? 'buyer' : 'seller';
      setAppRole(finalRole);
      setAppUser({
        ...user,
        name: reg.name.trim(),
        fullName: reg.name.trim(),
        phoneNumber: mobileNumber,
        phone: mobileNumber,
        email: reg.email.trim() || undefined,
        role: reg.role || 'Seller',
        accountType: reg.accountType,
        branchName: reg.branchName,
        stateName: reg.stateName,
        city: reg.city.trim(),
        pincode: reg.pincode.trim(),
        address: reg.address.trim(),
      });
      // 3. Clear the sm_bp_draft draft
      await reg.clearDraft(userKey);
      // 4. Replace navigation stack with UnderReview so Back can't return into the wizard
      navigation.reset({ index: 0, routes: [{ name: 'UnderReview' }] });
    }
  };

  const currentMeta = STEP_META[reg.currentStep - 1] || STEP_META[0];
  const progressPercent = `${Math.round((reg.currentStep / 7) * 100)}%`;
  const stepperScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { keyboardVisible, effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  useEffect(() => {
    const x = Math.max(0, (reg.currentStep - 2) * 96);
    stepperScrollRef.current?.scrollTo({ x, animated: true });
  }, [reg.currentStep]);

  if (loadingInit) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />
        <LinearGradient
          colors={['#0A3A82', '#104698', '#0A2758']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.topCrest}
        >
          <SafeAreaView edges={['top']} style={styles.topCrestSafe}>
            <View style={styles.headerRow}>
              <SkeletonBox width={36} height={36} radius={11} tone="navy" />
              <View style={styles.logoCapsule}>
                <Logo width={108} />
              </View>
              <SkeletonBox width={76} height={26} radius={999} tone="amber" />
            </View>
            <View style={{ gap: 8, marginTop: 4 }}>
              <SkeletonBox width="36%" height={11} radius={5} tone="amber" />
              <SkeletonBox width="72%" height={22} radius={7} tone="navy" />
              <SkeletonBox width="88%" height={12} radius={5} tone="navy" />
            </View>
          </SafeAreaView>
        </LinearGradient>
        <FormScreenSkeleton sections={2} />
      </View>
    );
  }

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />

      {/* 1. Curved Royal Marine Navy Hero Crest + Interactive 7-Step Pill Stepper */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.topCrest}
      >
        <SafeAreaView
          edges={['top']}
          style={[styles.topCrestSafe, keyboardVisible && styles.topCrestSafeCompact]}
        >
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={handleBack}
              disabled={saving}
              style={styles.backGlassBtn}
              activeOpacity={0.8}
              accessibilityLabel="Back"
            >
              <Icon name="chevronL" size={17} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.logoCapsule}>
              <Logo width={108} />
            </View>

            {keyboardVisible ? (
              <TouchableOpacity
                onPress={() => Keyboard.dismiss()}
                style={styles.doneKeyboardPill}
                activeOpacity={0.85}
              >
                <Text style={styles.doneKeyboardPillText}>Done ✓</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>Step {reg.currentStep} / 7</Text>
              </View>
            )}
          </View>

          {/* Step Headline directly inside the Navy Crest */}
          <View style={styles.crestTitleBlock}>
            {!keyboardVisible && (
              <Text style={styles.crestEyebrow}>{tr(currentMeta.label).toUpperCase()}</Text>
            )}
            <Text
              style={[styles.crestTitle, keyboardVisible && styles.crestTitleCompact]}
              numberOfLines={keyboardVisible ? 1 : 2}
            >
              {tr(currentMeta.title)}
            </Text>
            {!keyboardVisible && (
              <Text style={styles.crestSubtitle} numberOfLines={2}>
                {tr(currentMeta.subtitle)}
              </Text>
            )}
          </View>

          {/* Progress Bar */}
          <View style={styles.progressTrack}>
            <LinearGradient
              colors={['#FCD34D', '#FFA000']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.progressFill, { width: progressPercent as any }]}
            />
          </View>

          {/* Interactive 7-Step Horizontal Pills (collapsed while typing so inputs stay visible) */}
          {!keyboardVisible && (
            <ScrollView
              ref={stepperScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.stepperRow}
            >
              {STEP_META.map(m => {
                const isCurrent = m.step === reg.currentStep;
                const isCompleted =
                  m.step < reg.currentStep || reg.completedSteps.includes(m.step);
                const canTap = !saving && (m.step < reg.currentStep || isCompleted);

                return (
                  <TouchableOpacity
                    key={m.step}
                    disabled={!canTap}
                    onPress={() => {
                      if (canTap) {
                        setStepError('');
                        reg.setStep(m.step);
                      }
                    }}
                    style={[
                      styles.stepChip,
                      isCompleted && !isCurrent && styles.stepChipCompleted,
                      isCurrent && styles.stepChipCurrent,
                    ]}
                    activeOpacity={canTap ? 0.8 : 1}
                  >
                    <View
                      style={[
                        styles.stepChipNum,
                        isCompleted && !isCurrent && styles.stepChipNumCompleted,
                        isCurrent && styles.stepChipNumCurrent,
                      ]}
                    >
                      {isCompleted && !isCurrent ? (
                        <Icon name="check" size={10} color="#FFFFFF" />
                      ) : (
                        <Text
                          style={[
                            styles.stepChipNumText,
                            isCurrent && styles.stepChipNumTextCurrent,
                          ]}
                        >
                          {m.step}
                        </Text>
                      )}
                    </View>
                    <Text
                      style={[
                        styles.stepChipLabel,
                        isCurrent && styles.stepChipLabelCurrent,
                        isCompleted && !isCurrent && styles.stepChipLabelCompleted,
                      ]}
                      numberOfLines={1}
                    >
                      {tr(m.label)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </SafeAreaView>
      </LinearGradient>

      {/* 2. Step Body inside KeyboardAvoidingView + Dynamic Android 15 Keyboard Inset */}
      <KeyboardAvoidingView
        style={{ flex: 1, paddingBottom: effectiveBottomInset }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            keyboardVisible && styles.scrollContentKeyboardOpen,
          ]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.body}>
            {/* Step Body */}
            {reg.currentStep === 1 && (
              <RoleStep
                selectedRole={reg.role}
                onSelectRole={r => {
                  setStepError('');
                  reg.setWizardRole(r);
                }}
                roles={reg.roles}
                productTypes={reg.productTypes}
                loading={loadingRoles}
                loadError={rolesError}
                onRetry={async () => {
                  const tok = await resolveToken();
                  loadRolesAndProductTypes(tok);
                }}
                onSignInAgain={async () => {
                  await logout();
                  navigation.reset({ index: 0, routes: [{ name: 'PublicLanding' }] });
                }}
              />
            )}

            {reg.currentStep === 2 && (
              <AccountTypeStep
                selectedAccountType={reg.accountType}
                onSelectAccountType={t => {
                  setStepError('');
                  reg.setWizardAccountType(t);
                }}
              />
            )}

            {reg.currentStep === 3 && (
              <ProfileStep
                accountType={reg.accountType}
                mobileNumber={mobileNumber}
                name={reg.name}
                email={reg.email}
                address={reg.address}
                city={reg.city}
                stateId={reg.stateId}
                stateName={reg.stateName}
                pincode={reg.pincode}
                states={reg.states}
                loadingStates={loadingStates}
                statesError={statesError}
                onRetryStates={() => loadStates(activeToken)}
                onChangeField={(field, value) => {
                  setStepError('');
                  reg.setProfileField(field, value);
                }}
              />
            )}

            {reg.currentStep === 4 && (
              <BranchStep
                branches={reg.branches}
                selectedBranchId={reg.branchId}
                onSelectBranch={b => {
                  setStepError('');
                  reg.setBranchSelection(b);
                }}
                loading={loadingBranches}
                loadError={branchesError}
                onRetry={() => loadBranches(activeToken)}
              />
            )}

            {reg.currentStep === 5 && (
              <OperationsStep
                role={reg.role}
                productTypes={reg.productTypes}
                states={reg.states}
                districts={reg.districts}
                coastalPorts={reg.coastalPorts}
                inlandAquaFarms={reg.inlandAquaFarms}
                loadingProductTypes={loadingProductTypes}
                loadingDistricts={loadingDistricts}
                loadingSupplyLocations={loadingSupplyLocations}
                selectedProductTypeId={reg.productTypeId}
                selectedProductTypeName={reg.productTypeName}
                operatingStateIds={reg.operatingStateIds}
                operatingDistrictIds={reg.operatingDistrictIds}
                selectedCoastalPortIds={reg.selectedCoastalPortIds}
                selectedInlandAquaFarmIds={reg.selectedInlandAquaFarmIds}
                supplyLocations={reg.supplyLocations}
                onSelectProductType={(id, name) => {
                  setStepError('');
                  reg.setProductType(id, name);
                }}
                onToggleState={sId => {
                  setStepError('');
                  reg.toggleOperatingState(sId);
                }}
                onToggleDistrict={dId => {
                  setStepError('');
                  reg.toggleOperatingDistrict(dId);
                }}
                onSetDistricts={dIds => {
                  setStepError('');
                  reg.setOperatingDistricts(dIds);
                }}
                onToggleCoastalPort={portId => {
                  setStepError('');
                  reg.toggleCoastalPort(portId);
                }}
                onToggleInlandAquaFarm={farmId => {
                  setStepError('');
                  reg.toggleInlandAquaFarm(farmId);
                }}
                onSaveLocation={(entry, editIdx) => {
                  setStepError('');
                  reg.saveSupplyLocation(entry, editIdx);
                }}
                onRemoveLocation={idx => {
                  setStepError('');
                  reg.removeSupplyLocation(idx);
                }}
                onRetryDistricts={async () => {
                  const tok = activeToken || (await resolveToken());
                  loadDistricts(tok);
                }}
                onRetrySupplyLocations={async () => {
                  const tok = activeToken || (await resolveToken());
                  loadSupplyLocations(tok);
                }}
              />
            )}

            {reg.currentStep === 6 && (
              <ProductFocusStep
                productTypeName={reg.productTypeName}
                categories={reg.categories}
                selectedCategoryIds={reg.categoryIds}
                selectedSubcategoryIds={reg.subcategoryIds}
                loading={loadingCategories}
                loadError={categoriesError}
                onRetry={() =>
                  loadCategoriesForProductType(reg.productTypeId, activeToken)
                }
                onToggleCategory={cat => {
                  setStepError('');
                  reg.toggleCategory(cat);
                }}
                onToggleVariety={(subId, catId) => {
                  setStepError('');
                  reg.toggleVariety(subId, catId);
                }}
              />
            )}

            {reg.currentStep === 7 && (
              <ReviewStep
                rejectionReason={reg.rejectionReason}
                role={reg.role}
                accountType={reg.accountType}
                name={reg.name}
                mobileNumber={mobileNumber}
                email={reg.email}
                address={reg.address}
                city={reg.city}
                stateName={
                  reg.stateName ||
                  reg.states.find(s => sameGuid(s.id, reg.stateId))?.name ||
                  ''
                }
                pincode={reg.pincode}
                branchName={reg.branchName}
                branchCity={reg.branchCity}
                branchStateName={reg.branchStateName}
                productTypeName={reg.productTypeName}
                operatingStateIds={reg.operatingStateIds}
                operatingDistrictIds={reg.operatingDistrictIds}
                states={reg.states}
                districts={reg.districts}
                supplyLocations={reg.supplyLocations}
                selectedMasterLocationNames={
                  isAquaProductType(reg.productTypeName)
                    ? reg.selectedInlandAquaFarmIds
                        .map(id => reg.inlandAquaFarms.find(f => sameGuid(f.id, id))?.name)
                        .filter((n): n is string => Boolean(n))
                    : reg.selectedCoastalPortIds
                        .map(id => reg.coastalPorts.find(p => sameGuid(p.id, id))?.name)
                        .filter((n): n is string => Boolean(n))
                }
                categoryCount={reg.categoryIds.length}
                varietyCount={reg.subcategoryIds.length}
                onGoToStep={step => {
                  setStepError('');
                  reg.setStep(step);
                }}
              />
            )}

            {/* 5. Error Banner */}
            {Boolean(stepError) && (
              <View style={styles.errorBanner} accessibilityRole="alert">
                <Icon name="alert" size={18} color={T.danger} />
                <Text style={styles.errorBannerText}>{stepError}</Text>
              </View>
            )}
          </View>
        </ScrollView>

        {/* 6. Modern Gradient Sticky Footer (hidden while keyboard is open to maximize form space) */}
        {!keyboardVisible && (
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <View style={styles.footerButtonsRow}>
            {reg.currentStep >= 2 && (
              <TouchableOpacity
                onPress={handleBack}
                disabled={saving}
                style={[styles.backBtn, saving && styles.btnDisabled]}
                activeOpacity={0.8}
              >
                <Icon name="chevronL" size={16} color={T.navy} />
                <Text style={styles.backBtnText}>{tr('Back')}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={handleContinueOrSubmit}
              disabled={saving}
              style={[styles.primaryBtnWrap, saving && styles.btnDisabled]}
              activeOpacity={0.88}
            >
              <LinearGradient
                colors={
                  reg.currentStep === 7
                    ? ['#0A3A82', '#144FA4']
                    : ['#FFA000', '#E58E00']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.primaryBtn}
              >
                {saving ? (
                  <View style={styles.primaryBtnInner}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>
                      {reg.currentStep === 7 ? tr('Submitting…') : tr('Saving…')}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.primaryBtnInner}>
                    {reg.currentStep === 7 && (
                      <Icon name="shield" size={16} color="#FFFFFF" />
                    )}
                    <Text style={styles.primaryBtnText}>
                      {reg.currentStep === 7
                        ? tr('Submit application')
                        : tr('Continue →')}
                    </Text>
                  </View>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
        )}
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  initLoader: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  initLoaderText: { fontSize: 14, color: T.text2, fontWeight: '600' },

  // Curved Royal Marine Navy Hero Crest
  topCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 6,
  },
  topCrestSafe: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
    gap: 10,
  },
  topCrestSafeCompact: {
    paddingBottom: 10,
    gap: 6,
  },
  doneKeyboardPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  doneKeyboardPillText: {
    color: T.navy,
    fontSize: 11.5,
    fontWeight: '900',
  },
  crestTitleCompact: {
    fontSize: 18,
    lineHeight: 22,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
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
  stepPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', letterSpacing: 0.2 },

  crestTitleBlock: { gap: 3, marginTop: 2 },
  crestEyebrow: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FCD34D',
    letterSpacing: 0.9,
  },
  crestTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: -0.3,
    lineHeight: 26,
  },
  crestSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.84)',
    lineHeight: 17,
  },

  progressTrack: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: { height: 4, borderRadius: 2 },

  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingTop: 2,
  },
  stepChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  stepChipCompleted: {
    backgroundColor: 'rgba(34,197,94,0.2)',
    borderColor: 'rgba(134,239,172,0.45)',
  },
  stepChipCurrent: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  stepChipNum: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepChipNumCompleted: { backgroundColor: '#16A34A' },
  stepChipNumCurrent: { backgroundColor: T.navy },
  stepChipNumText: { fontSize: 10, fontWeight: '900', color: 'rgba(255,255,255,0.88)' },
  stepChipNumTextCurrent: { color: '#FFFFFF' },
  stepChipLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.78)' },
  stepChipLabelCurrent: { color: T.navy, fontWeight: '900' },
  stepChipLabelCompleted: { color: '#DCFCE7', fontWeight: '800' },

  scrollContent: { paddingBottom: 28 },
  scrollContentKeyboardOpen: { paddingBottom: 48 },
  body: { padding: 16, gap: 14 },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: T.danger,
    lineHeight: 18,
  },

  footer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 6,
  },
  footerButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  backBtnText: { fontSize: 14, fontWeight: '800', color: T.navy },
  primaryBtnWrap: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#0A3A82',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryBtn: {
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.2 },
  btnDisabled: { opacity: 0.6 },
});

