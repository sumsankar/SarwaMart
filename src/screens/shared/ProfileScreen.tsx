import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  ActivityIndicator,
  Platform,
  Linking,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Avatar } from '../../components/ui/Avatar';
import { Icon } from '../../components/ui/Icon';
import { PickerListSkeleton } from '../../components/ui/Skeleton';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { T } from '../../constants/tokens';
import { APP_VERSION_LABEL } from '../../constants/appVersion';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useAppStore } from '../../store/appStore';
import { useI18n, LANGUAGES, LangKey } from '../../constants/i18n';
import { useT } from '../../i18n';
import {
  isSellerAqua,
  getSellerProductTypeLabel,
  getSellerSupplyLocationLabel,
  getSellerSupplyLocations,
  getSellerCategories,
  getSellerSubcategories,
} from '../../services/sellerService';
import {
  getBuyerOperatingDistricts,
  getBuyerOperatingStates,
  getBuyerPaymentAgreementLabel,
} from '../../services/buyerService';

interface StateItem {
  id?: string;
  name: string;
  code?: string;
}

const getApiUrl = (endpoint: string, base: string) => {
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let resolvedBase = cleanBase;
  if (Platform.OS === 'android') {
    if (resolvedBase.includes('localhost')) {
      resolvedBase = resolvedBase.replace('localhost', '10.0.2.2');
    } else if (resolvedBase.includes('127.0.0.1')) {
      resolvedBase = resolvedBase.replace('127.0.0.1', '10.0.2.2');
    }
  }
  return `${resolvedBase}${cleanEndpoint}`;
};

const maskAccountNumber = (acc?: string) => {
  if (!acc) return 'Not configured';
  const clean = String(acc).trim();
  if (clean.length <= 4) return clean;
  return `XXXX${clean.slice(-4)}`;
};

export const ProfileScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const { role, user, token, apiBaseUrl, setUser, showToast, fetchUserProfile } = useAppStore();
  const { lang, setLang } = useI18n();
  const t = useT();
  const { effectiveBottomInset, onContainerLayout } = useKeyboardInset();
  const isSeller = role === 'seller';

  const rawName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : null);
  const userName = rawName || (isSeller ? 'Seller Account' : 'Buyer Account');
  const accountType = user?.accountType || user?.type || 'Individual';
  const userPhone = user?.phoneNumber || user?.phone || user?.mobile || '';
  const userEmail = user?.email || '';
  const userCompany = user?.companyName || user?.businessName || '';
  const userState = user?.stateName || user?.state || '';
  const userCity = user?.city || '';
  const userPincode = user?.pincode || '';
  const userAddress = user?.address || '';

  // Seller Business Profile read-only fields from GET /api/v1/auth/me
  const productTypeLabel = getSellerProductTypeLabel(user);
  const isAqua = isSellerAqua(user);
  const supplyLocationLabel = getSellerSupplyLocationLabel(user);
  const supplyLocations = getSellerSupplyLocations(user);
  const sellerCategories = getSellerCategories(user);
  const sellerSubcategories = getSellerSubcategories(user);
  const buyerPaymentAgreement = getBuyerPaymentAgreementLabel(user);
  const buyerStates = getBuyerOperatingStates(user);
  const buyerDistricts = getBuyerOperatingDistricts(user);

  const branchName =
    user?.branchName ||
    user?.branch?.name ||
    user?.operationalBranchName ||
    'SarwaMart Nearest Branch';
  const branchPhone =
    user?.branchPhone ||
    user?.branch?.phone ||
    user?.branch?.contactPhone ||
    '+91 1800 123 4567';

  const kycStatus = user?.kycStatus || user?.verificationStatus || 'Approved';
  const gstNumber = user?.gstNumber || user?.gstin || user?.taxId || '';
  const panNumber = user?.panNumber || user?.pan || '';
  const aadhaarNumber = user?.aadhaarNumber || user?.aadhaar || '';
  const uploadedDocs: any[] = Array.isArray(user?.documents) ? user.documents : [];

  const bankDetails = user?.bankDetails || user?.bankAccount || {};
  const bankName = bankDetails?.bankName || user?.bankName || '';
  const accountHolderName = bankDetails?.accountHolderName || bankDetails?.accountName || user?.accountHolderName || userName;
  const accountNumber = bankDetails?.accountNumber || user?.accountNumber || '';
  const ifscCode = bankDetails?.ifscCode || bankDetails?.ifsc || user?.ifscCode || '';
  const upiId = bankDetails?.upiId || user?.upiId || '';

  // Dynamic Stats from /api/v1/auth/me endpoint
  const listingsVal = user?.listingsCount ?? 0;
  const requestsVal = user?.requestsCount ?? 0;
  const statVal1 = isSeller ? String(listingsVal) : String(requestsVal);
  const statLabel1 = isSeller ? 'Listings' : 'Requests';

  const rawMemberDate =
    user?.memberSince ||
    user?.createdAt ||
    user?.createdDate ||
    user?.joiningDate ||
    user?.registeredOn;
  const formatMemberSince = (raw?: string) => {
    if (!raw) return '2026';
    try {
      const dateObj = new Date(raw);
      if (!isNaN(dateObj.getTime())) {
        const month = dateObj.toLocaleString('en-US', { month: 'short' });
        const year = dateObj.getFullYear();
        return `${month} ${year}`;
      }
    } catch { }
    return String(raw);
  };
  const memberSinceText = formatMemberSince(rawMemberDate);

  useEffect(() => {
    fetchUserProfile();
  }, []);

  const SECTIONS = isSeller
    ? [
      { title: 'Personal Details', icon: 'user' },
      { title: 'Business Profile & Branch', icon: 'building' },
      { title: `Supply Locations (${supplyLocationLabel}s)`, icon: 'mapPin' },
      { title: 'Categories & Varieties', icon: 'fish' },
      { title: 'KYC & Verification Documents', icon: 'shield' },
      { title: 'Bank Account (Settlements)', icon: 'receipt' },
      { title: 'Security & Language', icon: 'globe' },
    ]
    : [
      { title: 'Personal Details', icon: 'user' },
      { title: 'Business Profile & Payment Agreement', icon: 'building' },
      { title: 'Operating States & Districts', icon: 'mapPin' },
      { title: 'Categories & Varieties', icon: 'fish' },
      { title: 'KYC & Documents', icon: 'shield' },
      { title: 'Bank Account Details', icon: 'receipt' },
      { title: 'Security & Language', icon: 'globe' },
    ];

  const [expandedSection, setExpandedSection] = useState<string | null>('Personal Details');
  const [saving, setSaving] = useState(false);

  // Personal Details Form
  const [form, setForm] = useState({
    fullName: userName,
    phone: userPhone,
    email: userEmail,
    companyName: userCompany,
    accountType: accountType,
    stateName: userState,
    city: userCity,
    pincode: userPincode,
    address: userAddress,
  });

  // Buyer-only editable state fallbacks
  const [selectedProducts, setSelectedProducts] = useState<string[]>([
    'Vannamei Shrimp',
    'Black Tiger Shrimp',
    'Sea Catfish (Katla)',
    'Rohu Fish',
    'Mud Crab',
  ]);
  const ALL_PRODUCTS = [
    'Vannamei Shrimp',
    'Black Tiger Shrimp',
    'Scampi',
    'Rohu Fish',
    'Sea Catfish (Katla)',
    'Tilapia',
    'Seer Fish (Surmai)',
    'Mud Crab',
    'Blue Crab',
    'Squid',
    'Lobster',
  ];

  const [selectedRegions, setSelectedRegions] = useState<string[]>([
    'Kakinada Port Hub',
    'Bhimavaram Aqua Zone',
    'Visakhapatnam Fishing Harbour',
  ]);
  const ALL_REGIONS = [
    'Kakinada Port Hub',
    'Bhimavaram Aqua Zone',
    'Visakhapatnam Fishing Harbour',
    'Nellore Sea Coast',
    'Machilipatnam',
    'Kochi Port, Kerala',
    'Chennai Harbour, Tamil Nadu',
  ];

  const [pinForm, setPinForm] = useState({
    currentPin: '',
    newPin: '',
    confirmPin: '',
  });

  const [prefs, setPrefs] = useState({
    whatsapp: true,
    sms: true,
  });

  // States picker sub-modal
  const [statesList, setStatesList] = useState<StateItem[]>([]);
  const [statePickerOpen, setStatePickerOpen] = useState(false);
  const [loadingStates, setLoadingStates] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        fullName: rawName || '',
        phone: userPhone,
        email: userEmail,
        companyName: userCompany,
        accountType: accountType,
        stateName: userState,
        city: userCity,
        pincode: userPincode,
        address: userAddress,
      });
    }
  }, [user]);

  const fetchStates = async () => {
    if (statesList.length > 0) return;
    setLoadingStates(true);
    try {
      const url = getApiUrl('/api/v1/states?includeInactive=false', apiBaseUrl);
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const rawArray = Array.isArray(data) ? data : data.items || data.data || [];
        const parsed: StateItem[] = rawArray
          .map((s: any) => ({
            id: s.id || s.stateId,
            name: typeof s === 'string' ? s : s.name || s.stateName || s.title || '',
            code: s.code || s.stateCode,
          }))
          .filter((s: StateItem) => s.name.length > 0);

        setStatesList(parsed);
      }
    } catch (e) {
      console.warn('Error fetching states in profile:', e);
    } finally {
      setLoadingStates(false);
    }
  };

  const toggleSection = (title: string) => {
    if (title === 'Personal Details') fetchStates();
    setExpandedSection((prev) => (prev === title ? null : title));
  };

  const handleCallBranch = (reason?: string) => {
    const cleanPhone = String(branchPhone).replace(/[^0-9+]/g, '');
    Alert.alert(
      reason || 'Contact Assigned Branch',
      `To update verified Business Profile details (product type, supply locations, categories, KYC, or settlement bank account), please contact your assigned branch officer at ${branchName} (${branchPhone}).`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Call ${branchName}`,
          onPress: () => {
            Linking.openURL(`tel:${cleanPhone}`).catch(() => {
              showToast(`Call ${branchPhone}`, 'info');
            });
          },
        },
      ]
    );
  };

  const handleSavePersonal = async () => {
    if (!form.fullName.trim()) {
      showToast('Please enter your full name', 'error');
      return;
    }
    setSaving(true);
    const updatedProfile = {
      ...user,
      fullName: form.fullName.trim(),
      name: form.fullName.trim(),
      email: form.email.trim(),
      companyName: form.companyName.trim(),
      businessName: form.companyName.trim(),
      stateName: form.stateName,
      state: form.stateName,
      city: form.city.trim(),
      pincode: form.pincode.trim(),
      address: form.address.trim(),
    };

    setUser(updatedProfile);

    if (token) {
      try {
        const url = getApiUrl('/api/v1/auth/profile', apiBaseUrl);
        await fetch(url, {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            email: form.email.trim() || undefined,
            companyName: form.companyName.trim() || undefined,
            stateName: form.stateName || undefined,
            city: form.city.trim() || undefined,
            pincode: form.pincode.trim() || undefined,
            address: form.address.trim() || undefined,
          }),
        });
      } catch (err) {
        console.warn('Backend profile update warning:', err);
      }
    }
    setSaving(false);
    showToast('Personal details updated!', 'success');
  };

  const handleSavePin = () => {
    if (pinForm.newPin && pinForm.newPin !== pinForm.confirmPin) {
      showToast('New PIN and Confirm PIN do not match', 'error');
      return;
    }
    showToast('Security PIN updated!', 'success');
    setPinForm({ currentPin: '', newPin: '', confirmPin: '' });
  };

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      <AppBar />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, paddingBottom: effectiveBottomInset }}
      >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 48 }}
      >
        {/* Curved Royal Marine Navy Profile Hero Crest */}
        <LinearGradient
          colors={['#0A3A82', '#104698', '#0A2758']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCrest}
        >
          <View style={styles.heroNavRow}>
            <TouchableOpacity
              onPress={() => nav.goBack()}
              style={styles.backGlassBtn}
              activeOpacity={0.8}
            >
              <Icon name="chevronL" size={18} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.heroNavTitle}>{t('My Profile')}</Text>
            <View style={{ width: 36 }} />
          </View>

          <View style={styles.hero}>
            <View style={styles.avatarWrap}>
              <Avatar name={userName} size={72} bg="rgba(255,255,255,0.2)" />
              <TouchableOpacity
                onPress={() => toggleSection('Personal Details')}
                style={styles.cameraBadge}
              >
                <Icon name="camera" size={11} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroName}>{userName}</Text>
              {userCompany ? <Text style={styles.heroSubText}>🏢 {userCompany}</Text> : null}
              {userPhone ? <Text style={styles.heroSubText}>📱 {userPhone}</Text> : null}
              <View style={styles.heroBadges}>
                <View style={isSeller ? styles.badgeSeller : styles.badgeType}>
                  <Text style={styles.badgeSellerText}>{t(isSeller ? 'Seller' : 'Buyer')}</Text>
                </View>
                {isSeller && (
                  <View style={[styles.badgeProductType, isAqua ? styles.badgeAqua : styles.badgeSea]}>
                    <Text style={styles.badgeProductTypeText}>
                      {isAqua ? `🦐 ${t('Aqua Food')}` : `🐟 ${t('Sea Food')}`}
                    </Text>
                  </View>
                )}
                <View style={styles.badgeType}>
                  <Text style={styles.badgeTypeText}>{t(accountType)}</Text>
                </View>
                <View style={styles.badgeKyc}>
                  <Text style={styles.badgeKycText}>✓ {t(kycStatus)}</Text>
                </View>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* Floating Stats Card */}
        <View style={styles.statsFloatWrap}>
          <View style={styles.statsRow}>
            {[
              [statVal1, statLabel1],
              [branchName, 'Assigned Branch'],
              [memberSinceText, 'Member since'],
            ].map(([v, l], i) => (
              <View key={l} style={[styles.statCell, i < 2 && styles.statCellBorder]}>
                <Text style={styles.statVal} numberOfLines={1}>
                  {v}
                </Text>
                <Text style={styles.statLabel}>{t(l)}</Text>
              </View>
            ))}
          </View>
        </View>

                      {/* Seller Read-Only Business Profile Banner */}
                      {isSeller && (
                        <View style={styles.sellerNoticeBanner}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.sellerNoticeTitle}>{t('Verified Seller Business Profile')}</Text>
                            <Text style={styles.sellerNoticeSub}>
                              {t('Trading configurations are verified by your assigned branch.')}
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.requestChangeBtn}
                            onPress={() => handleCallBranch('Request Profile Change')}
                            activeOpacity={0.85}
                          >
                            <Icon name="phone" size={13} color="#fff" />
                            <Text style={styles.requestChangeBtnText}>{t('Call Branch')}</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* ACCORDION SECTIONS */}
                      <View style={styles.accordionContainer}>
                        {SECTIONS.map((s) => {
                          const isExpanded = expandedSection === s.title;
                          return (
                            <View key={s.title} style={[styles.accordionCard, isExpanded && styles.accordionCardExpanded]}>
                              <TouchableOpacity
                                style={styles.accordionHeader}
                                onPress={() => toggleSection(s.title)}
                                activeOpacity={0.8}
                              >
                                <View style={styles.accordionHeaderLeft}>
                                  <View style={[styles.sectionIcon, isExpanded && styles.sectionIconActive]}>
                                    <Icon name={s.icon as any} size={18} color={isExpanded ? '#FFFFFF' : T.navy} />
                                  </View>
                                  <Text style={[styles.sectionTitle, isExpanded && styles.sectionTitleActive]}>
                                    {t(s.title)}
                                  </Text>
                                </View>
                                <View style={[styles.chevronBadge, isExpanded && styles.chevronBadgeActive]}>
                                  <Icon
                                    name={isExpanded ? 'chevronD' : 'chevronR'}
                                    size={14}
                                    color={isExpanded ? '#FFFFFF' : T.text3}
                                  />
                                </View>
                              </TouchableOpacity>

                              {isExpanded && (
                                <View style={styles.accordionBody}>
                                  {/* SECTION 1: PERSONAL DETAILS (EDITABLE) */}
                                  {s.title === 'Personal Details' && (
                                    <View style={styles.formContent}>
                                      <Input
                                        label="Full Name *"
                                        value={form.fullName}
                                        onChangeText={(v) => setForm((f) => ({ ...f, fullName: v }))}
                                        placeholder="e.g. Ravi Kumar"
                                      />
                                      <Text style={styles.labelTitle}>Registered Mobile Number (Verified)</Text>
                                      <View style={styles.readOnlyRoleBox}>
                                        <Text style={styles.readOnlyRoleText}>📱 {form.phone || 'Verified'}</Text>
                                      </View>
                                      <Input
                                        label="Email Address"
                                        value={form.email}
                                        onChangeText={(v) => setForm((f) => ({ ...f, email: v }))}
                                        placeholder="user@example.com"
                                        keyboardType="email-address"
                                      />
                                      <Input
                                        label="Company / Business Name"
                                        value={form.companyName}
                                        onChangeText={(v) => setForm((f) => ({ ...f, companyName: v }))}
                                        placeholder="e.g. Coastal Aqua Traders"
                                      />

                                      <View style={styles.gridRow}>
                                        <View style={{ flex: 1 }}>
                                          <Text style={styles.labelTitle}>Trade Role</Text>
                                          <View style={styles.readOnlyRoleBox}>
                                            <Text style={styles.readOnlyRoleText}>
                                              🔒 {isSeller ? 'Seller' : 'Buyer'}
                                            </Text>
                                          </View>
                                        </View>
                                        <View style={{ flex: 1 }}>
                                          <Text style={styles.labelTitle}>Account Type</Text>
                                          <View style={styles.readOnlyRoleBox}>
                                            <Text style={styles.readOnlyRoleText}>🔒 {accountType}</Text>
                                          </View>
                                        </View>
                                      </View>

                                      <Text style={styles.labelTitle}>State *</Text>
                                      <TouchableOpacity
                                        onPress={() => {
                                          fetchStates();
                                          setStatePickerOpen(true);
                                        }}
                                        style={styles.selectBtn}
                                        activeOpacity={0.8}
                                      >
                                        <Text style={styles.selectBtnText}>{form.stateName || 'Select State'}</Text>
                                        <Icon name="chevronR" size={16} color={T.navy} />
                                      </TouchableOpacity>

                                      <View style={styles.gridRow}>
                                        <View style={{ flex: 1 }}>
                                          <Input
                                            label="City / Hub"
                                            value={form.city}
                                            onChangeText={(v) => setForm((f) => ({ ...f, city: v }))}
                                            placeholder="Kakinada"
                                          />
                                        </View>
                                        <View style={{ flex: 1 }}>
                                          <Input
                                            label="Pincode"
                                            value={form.pincode}
                                            onChangeText={(v) => setForm((f) => ({ ...f, pincode: v }))}
                                            placeholder="533001"
                                            keyboardType="numeric"
                                            maxLength={6}
                                          />
                                        </View>
                                      </View>

                                      <Input
                                        label="Operating Address"
                                        value={form.address}
                                        onChangeText={(v) => setForm((f) => ({ ...f, address: v }))}
                                        placeholder="Door no., street, area"
                                        multiline
                                        numberOfLines={2}
                                      />

                                      <Button
                                        label={saving ? 'Saving...' : 'Save Personal Details'}
                                        onPress={handleSavePersonal}
                                        disabled={saving}
                                        style={{ marginTop: 10 }}
                                      />
                                    </View>
                                  )}

                                  {/* SELLER SECTION 2: BUSINESS PROFILE & BRANCH (READ-ONLY) */}
                                  {isSeller && s.title === 'Business Profile & Branch' && (
                                    <View style={styles.formContent}>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Primary Product Type</Text>
                                        <View style={styles.readOnlyValuePill}>
                                          <Text style={styles.readOnlyValuePillText}>
                                            {isAqua ? '🦐 Aqua Food (Inland Farms)' : '🐟 Sea Food (Coastal Ports)'}
                                          </Text>
                                        </View>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Sawramart Nearest Branch</Text>
                                        <Text style={styles.readOnlyVal}>{branchName}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Branch Officer Support</Text>
                                        <Text style={styles.readOnlyVal}>{branchPhone}</Text>
                                      </View>

                                      <TouchableOpacity
                                        style={styles.callBranchCardBtn}
                                        onPress={() => handleCallBranch('Call Branch Officer')}
                                        activeOpacity={0.85}
                                      >
                                        <Icon name="phone" size={15} color={T.navy} />
                                        <Text style={styles.callBranchCardBtnText}>
                                          Call {branchName} ({branchPhone})
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {/* SELLER SECTION 3: SUPPLY LOCATIONS (READ-ONLY) */}
                                  {isSeller && s.title.startsWith('Supply Locations') && (
                                    <View style={styles.formContent}>
                                      <Text style={styles.helperNotice}>
                                        Registered {supplyLocationLabel.toLowerCase()}s available when creating a listing:
                                      </Text>
                                      {supplyLocations.length === 0 ? (
                                        <View style={styles.emptyReadOnlyBox}>
                                          <Text style={styles.emptyReadOnlyText}>
                                            No {supplyLocationLabel.toLowerCase()}s mapped yet. Contact your branch officer to map your supply locations.
                                          </Text>
                                        </View>
                                      ) : (
                                        <View style={styles.chipGrid}>
                                          {supplyLocations.map((loc) => (
                                            <View key={loc.id} style={[styles.productChip, styles.productChipActive]}>
                                              <Text style={[styles.productChipText, styles.productChipTextActive]}>
                                                📍 {loc.name}
                                                {loc.districtName ? ` (${loc.districtName})` : ''}
                                              </Text>
                                            </View>
                                          ))}
                                        </View>
                                      )}
                                      <TouchableOpacity
                                        style={styles.requestInlineLink}
                                        onPress={() => handleCallBranch(`Add or Change ${supplyLocationLabel}s`)}
                                      >
                                        <Text style={styles.requestInlineLinkText}>
                                          Need to add another {supplyLocationLabel.toLowerCase()}? Request profile change →
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {/* SELLER SECTION 4: CATEGORIES & VARIETIES (READ-ONLY) */}
                                  {isSeller && s.title === 'Categories & Varieties' && (
                                    <View style={styles.formContent}>
                                      <Text style={styles.helperNotice}>
                                        Approved {productTypeLabel} categories & varieties in your seller catalogue:
                                      </Text>
                                      {sellerCategories.length === 0 ? (
                                        <View style={styles.emptyReadOnlyBox}>
                                          <Text style={styles.emptyReadOnlyText}>
                                            All {productTypeLabel} categories enabled by branch.
                                          </Text>
                                        </View>
                                      ) : (
                                        <View style={{ gap: 8 }}>
                                          <Text style={styles.labelTitle}>Categories ({sellerCategories.length})</Text>
                                          <View style={styles.chipGrid}>
                                            {sellerCategories.map((c) => (
                                              <View key={c.id} style={[styles.productChip, styles.productChipActive]}>
                                                <Text style={[styles.productChipText, styles.productChipTextActive]}>
                                                  ✓ {c.name}
                                                </Text>
                                              </View>
                                            ))}
                                          </View>
                                          {sellerSubcategories.length > 0 && (
                                            <>
                                              <Text style={[styles.labelTitle, { marginTop: 6 }]}>
                                                Varieties / Subcategories ({sellerSubcategories.length})
                                              </Text>
                                              <View style={styles.chipGrid}>
                                                {sellerSubcategories.map((sub) => (
                                                  <View key={sub.id} style={styles.productChip}>
                                                    <Text style={styles.productChipText}>{sub.name}</Text>
                                                  </View>
                                                ))}
                                              </View>
                                            </>
                                          )}
                                        </View>
                                      )}
                                      <TouchableOpacity
                                        style={styles.requestInlineLink}
                                        onPress={() => handleCallBranch('Update Product Catalogue')}
                                      >
                                        <Text style={styles.requestInlineLinkText}>
                                          Want to trade additional varieties? Request profile change →
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {/* SELLER SECTION 5: KYC & VERIFICATION DOCUMENTS (READ-ONLY) */}
                                  {isSeller && s.title === 'KYC & Verification Documents' && (
                                    <View style={styles.formContent}>
                                      <View style={styles.kycStatusBanner}>
                                        <Text style={styles.kycStatusText}>KYC Verification Status</Text>
                                        <StatusPill status={kycStatus} />
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>GSTIN</Text>
                                        <Text style={styles.readOnlyVal}>{gstNumber || 'Verified on file'}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>PAN Number</Text>
                                        <Text style={styles.readOnlyVal}>{panNumber || 'Verified on file'}</Text>
                                      </View>
                                      {aadhaarNumber ? (
                                        <View style={styles.readOnlyInfoRow}>
                                          <Text style={styles.readOnlyKey}>Aadhaar / ID</Text>
                                          <Text style={styles.readOnlyVal}>{maskAccountNumber(aadhaarNumber)}</Text>
                                        </View>
                                      ) : null}

                                      {uploadedDocs.length > 0 && (
                                        <View style={{ marginTop: 6, gap: 6 }}>
                                          <Text style={styles.labelTitle}>Verified Documents</Text>
                                          {uploadedDocs.map((doc: any, idx: number) => (
                                            <View key={doc.id || idx} style={styles.docItemRow}>
                                              <Icon name="checkCircle" size={14} color={T.green} />
                                              <Text style={styles.docItemName}>
                                                {doc.documentType || doc.name || doc.title || `Document #${idx + 1}`}
                                              </Text>
                                              <Text style={styles.docItemStatus}>{doc.status || 'Verified'}</Text>
                                            </View>
                                          ))}
                                        </View>
                                      )}
                                    </View>
                                  )}

                                  {/* SELLER SECTION 6: BANK ACCOUNT (READ-ONLY) */}
                                  {isSeller && s.title === 'Bank Account (Settlements)' && (
                                    <View style={styles.formContent}>
                                      <Text style={styles.helperNotice}>
                                        Payouts for accepted deals and direct purchases are settled to this verified bank account:
                                      </Text>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Account Holder</Text>
                                        <Text style={styles.readOnlyVal}>{accountHolderName}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Bank Name</Text>
                                        <Text style={styles.readOnlyVal}>{bankName || 'Verified Bank'}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Account Number</Text>
                                        <Text style={styles.readOnlyVal}>{maskAccountNumber(accountNumber)}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>IFSC Code</Text>
                                        <Text style={styles.readOnlyVal}>{ifscCode || 'Verified'}</Text>
                                      </View>
                                      {upiId ? (
                                        <View style={styles.readOnlyInfoRow}>
                                          <Text style={styles.readOnlyKey}>UPI ID</Text>
                                          <Text style={styles.readOnlyVal}>{upiId}</Text>
                                        </View>
                                      ) : null}

                                      <TouchableOpacity
                                        style={styles.requestInlineLink}
                                        onPress={() => handleCallBranch('Change Settlement Bank Account')}
                                      >
                                        <Text style={styles.requestInlineLinkText}>
                                          Need to update settlement bank details? Contact branch officer →
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {/* BUYER SECTIONS (READ-ONLY FROM /auth/me PER BUYER_JOURNEY_SPEC.md §14) */}
                                  {!isSeller && s.title === 'Business Profile & Payment Agreement' && (
                                    <View style={styles.formContent}>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Primary Product Type</Text>
                                        <View style={styles.readOnlyValuePill}>
                                          <Text style={styles.readOnlyValuePillText}>
                                            {isAqua ? '💧 Aqua Food' : '⚓ Sea Food'}
                                          </Text>
                                        </View>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Payment Agreement</Text>
                                        <View style={styles.readOnlyValuePill}>
                                          <Text style={styles.readOnlyValuePillText}>
                                            {buyerPaymentAgreement}
                                          </Text>
                                        </View>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Sawramart Nearest Branch</Text>
                                        <Text style={styles.readOnlyVal}>{branchName}</Text>
                                      </View>
                                      <TouchableOpacity
                                        style={styles.callBranchCardBtn}
                                        onPress={() => handleCallBranch('Call Branch Officer')}
                                        activeOpacity={0.85}
                                      >
                                        <Icon name="phone" size={15} color={T.navy} />
                                        <Text style={styles.callBranchCardBtnText}>
                                          Call {branchName} ({branchPhone})
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {!isSeller && s.title === 'Operating States & Districts' && (
                                    <View style={styles.formContent}>
                                      <Text style={styles.helperNotice}>
                                        Operating states and districts that decide the listings you can trade on and the districts your requests can source from:
                                      </Text>
                                      {buyerStates.length > 0 && (
                                        <View style={{ gap: 6 }}>
                                          <Text style={styles.labelTitle}>
                                            Operating States ({buyerStates.length})
                                          </Text>
                                          <View style={styles.chipGrid}>
                                            {buyerStates.map(st => (
                                              <View key={st.id} style={[styles.productChip, styles.productChipActive]}>
                                                <Text style={[styles.productChipText, styles.productChipTextActive]}>
                                                  ✓ {st.name}
                                                </Text>
                                              </View>
                                            ))}
                                          </View>
                                        </View>
                                      )}
                                      {buyerDistricts.length > 0 ? (
                                        <View style={{ gap: 6, marginTop: 6 }}>
                                          <Text style={styles.labelTitle}>
                                            Operating Districts ({buyerDistricts.length})
                                          </Text>
                                          <View style={styles.chipGrid}>
                                            {buyerDistricts.map(dt => (
                                              <View key={dt.id} style={styles.productChip}>
                                                <Text style={styles.productChipText}>
                                                  📍 {dt.name}
                                                  {dt.stateName ? ` (${dt.stateName})` : ''}
                                                </Text>
                                              </View>
                                            ))}
                                          </View>
                                        </View>
                                      ) : (
                                        <View style={styles.emptyReadOnlyBox}>
                                          <Text style={styles.emptyReadOnlyText}>
                                            All districts in your operating states enabled.
                                          </Text>
                                        </View>
                                      )}
                                      <TouchableOpacity
                                        style={styles.requestInlineLink}
                                        onPress={() => handleCallBranch('Change Operating Region')}
                                      >
                                        <Text style={styles.requestInlineLinkText}>
                                          Need to change your product type, region or categories? Contact your branch officer →
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {!isSeller && s.title === 'Categories & Varieties' && (
                                    <View style={styles.formContent}>
                                      <Text style={styles.helperNotice}>
                                        My {productTypeLabel} categories and varieties:
                                      </Text>
                                      {sellerCategories.length === 0 ? (
                                        <View style={styles.emptyReadOnlyBox}>
                                          <Text style={styles.emptyReadOnlyText}>
                                            All {productTypeLabel} categories enabled by branch.
                                          </Text>
                                        </View>
                                      ) : (
                                        <View style={{ gap: 8 }}>
                                          <Text style={styles.labelTitle}>
                                            Categories ({sellerCategories.length})
                                          </Text>
                                          <View style={styles.chipGrid}>
                                            {sellerCategories.map(c => (
                                              <View key={c.id} style={[styles.productChip, styles.productChipActive]}>
                                                <Text style={[styles.productChipText, styles.productChipTextActive]}>
                                                  ✓ {c.name}
                                                </Text>
                                              </View>
                                            ))}
                                          </View>
                                          {sellerSubcategories.length > 0 && (
                                            <>
                                              <Text style={[styles.labelTitle, { marginTop: 6 }]}>
                                                Varieties ({sellerSubcategories.length})
                                              </Text>
                                              <View style={styles.chipGrid}>
                                                {sellerSubcategories.map(sub => (
                                                  <View key={sub.id} style={styles.productChip}>
                                                    <Text style={styles.productChipText}>{sub.name}</Text>
                                                  </View>
                                                ))}
                                              </View>
                                            </>
                                          )}
                                        </View>
                                      )}
                                      <TouchableOpacity
                                        style={styles.requestInlineLink}
                                        onPress={() => handleCallBranch('Change Categories')}
                                      >
                                        <Text style={styles.requestInlineLinkText}>
                                          Need to change your product type, region or categories? Contact your branch officer →
                                        </Text>
                                      </TouchableOpacity>
                                    </View>
                                  )}

                                  {!isSeller && s.title === 'KYC & Documents' && (
                                    <View style={styles.formContent}>
                                      <View style={styles.kycStatusBanner}>
                                        <Text style={styles.kycStatusText}>Status</Text>
                                        <StatusPill status={kycStatus} />
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>GSTIN</Text>
                                        <Text style={styles.readOnlyVal}>{gstNumber || 'Verified'}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>PAN</Text>
                                        <Text style={styles.readOnlyVal}>{panNumber || 'Verified'}</Text>
                                      </View>
                                    </View>
                                  )}

                                  {!isSeller && s.title === 'Bank Account Details' && (
                                    <View style={styles.formContent}>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Account Holder</Text>
                                        <Text style={styles.readOnlyVal}>{accountHolderName}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>Account Number</Text>
                                        <Text style={styles.readOnlyVal}>{maskAccountNumber(accountNumber)}</Text>
                                      </View>
                                      <View style={styles.readOnlyInfoRow}>
                                        <Text style={styles.readOnlyKey}>IFSC Code</Text>
                                        <Text style={styles.readOnlyVal}>{ifscCode || 'Verified'}</Text>
                                      </View>
                                    </View>
                                  )}

                                  {/* SECTION: SECURITY & LANGUAGE */}
                                  {s.title === 'Security & Language' && (
                                    <View style={styles.formContent}>
                                      <Text style={styles.labelTitle}>App Language (English / తెలుగు / हिन्दी)</Text>
                                      <View style={styles.pillRow}>
                                        {LANGUAGES.map((l) => {
                                          const active = lang === l.code;
                                          return (
                                            <TouchableOpacity
                                              key={l.code}
                                              onPress={() => {
                                                setLang(l.code as LangKey);
                                                showToast(`Language switched to ${l.name}`, 'success');
                                              }}
                                              style={[styles.pillOption, active && styles.pillOptionActive]}
                                            >
                                              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                                                {l.flag} {l.native} ({l.name})
                                              </Text>
                                            </TouchableOpacity>
                                          );
                                        })}
                                      </View>

                                      <Text style={[styles.labelTitle, { marginTop: 8 }]}>Notification Channels</Text>
                                      <TouchableOpacity
                                        style={styles.toggleRow}
                                        onPress={() => setPrefs((p) => ({ ...p, whatsapp: !p.whatsapp }))}
                                      >
                                        <Text style={styles.toggleText}>WhatsApp Trade Alerts</Text>
                                        <Text style={{ fontSize: 14, fontWeight: '700', color: prefs.whatsapp ? T.green : T.text3 }}>
                                          {prefs.whatsapp ? 'ON' : 'OFF'}
                                        </Text>
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={styles.toggleRow}
                                        onPress={() => setPrefs((p) => ({ ...p, sms: !p.sms }))}
                                      >
                                        <Text style={styles.toggleText}>SMS Deal & Invoice Updates</Text>
                                        <Text style={{ fontSize: 14, fontWeight: '700', color: prefs.sms ? T.green : T.text3 }}>
                                          {prefs.sms ? 'ON' : 'OFF'}
                                        </Text>
                                      </TouchableOpacity>

                                      <Text style={[styles.labelTitle, { marginTop: 12 }]}>Change Security PIN</Text>
                                      <Input
                                        label="Current PIN"
                                        value={pinForm.currentPin}
                                        onChangeText={(v) => setPinForm((f) => ({ ...f, currentPin: v }))}
                                        keyboardType="numeric"
                                        secureTextEntry
                                        maxLength={6}
                                      />
                                      <Input
                                        label="New PIN"
                                        value={pinForm.newPin}
                                        onChangeText={(v) => setPinForm((f) => ({ ...f, newPin: v }))}
                                        keyboardType="numeric"
                                        secureTextEntry
                                        maxLength={6}
                                      />
                                      <Input
                                        label="Confirm New PIN"
                                        value={pinForm.confirmPin}
                                        onChangeText={(v) => setPinForm((f) => ({ ...f, confirmPin: v }))}
                                        keyboardType="numeric"
                                        secureTextEntry
                                        maxLength={6}
                                      />
                                      <Button
                                        label="Update Security PIN"
                                        onPress={handleSavePin}
                                        style={{ marginTop: 8 }}
                                      />
                                    </View>
                                  )}
                                </View>
                              )}
                            </View>
                          );
                        })}

                        {isSeller && (
                          <TouchableOpacity
                            style={styles.requestProfileChangeCard}
                            onPress={() => handleCallBranch('Request Business Profile Change')}
                            activeOpacity={0.85}
                          >
                            <Icon name="phone" size={18} color={T.navy} />
                            <View style={{ flex: 1 }}>
                              <Text style={styles.requestProfileChangeTitle}>Request Business Profile Change</Text>
                              <Text style={styles.requestProfileChangeSub}>
                                Contact {branchName} ({branchPhone}) to modify ports, farms, categories, or bank details
                              </Text>
                            </View>
                            <Icon name="chevronR" size={16} color={T.navy} />
                          </TouchableOpacity>
                        )}

                        <View style={styles.versionFooter}>
                          <Text style={styles.versionFooterText}>SarwaMart {APP_VERSION_LABEL}</Text>
                        </View>
                      </View>
                    </ScrollView>
      </KeyboardAvoidingView>

      <RoleBottomBar />

                    {/* STATE PICKER SUB-MODAL */}
                    <Modal
                      visible={statePickerOpen}
                      animationType="slide"
                      transparent
                      onRequestClose={() => setStatePickerOpen(false)}
                    >
                      <View style={styles.modalOverlay}>
                        <View style={styles.modalSheet}>
                          <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Select State</Text>
                            <TouchableOpacity onPress={() => setStatePickerOpen(false)} style={styles.closeBtn}>
                              <Text style={styles.closeBtnText}>✕</Text>
                            </TouchableOpacity>
                          </View>
                          {loadingStates ? (
                            <PickerListSkeleton count={7} />
                          ) : (
                            <FlatList
                              data={statesList}
                              keyExtractor={(item, index) => item.id || `state_${index}`}
                              renderItem={({ item }) => (
                                <TouchableOpacity
                                  style={[styles.stateItem, form.stateName === item.name && styles.stateItemActive]}
                                  onPress={() => {
                                    setForm((f) => ({ ...f, stateName: item.name }));
                                    setStatePickerOpen(false);
                                  }}
                                >
                                  <Text
                                    style={[
                                      styles.stateItemText,
                                      form.stateName === item.name && styles.stateItemTextActive,
                                    ]}
                                  >
                                    {item.name}
                                  </Text>
                                  {form.stateName === item.name && (
                                    <Text style={{ color: T.navy, fontWeight: '800' }}>✓</Text>
                                  )}
                                </TouchableOpacity>
                              )}
                            />
                          )}
                        </View>
                      </View>
                    </Modal>
                  </View>
                  );
};

                  const styles = StyleSheet.create({
                  container: {flex: 1, backgroundColor: '#F1F5F9' },
                  heroCrest: {
                    borderBottomLeftRadius: 26,
                  borderBottomRightRadius: 26,
                  paddingBottom: 34,
                  shadowColor: '#0A1D37',
                  shadowOffset: {width: 0, height: 8 },
                  shadowOpacity: 0.16,
                  shadowRadius: 14,
                  elevation: 6,
  },
                  heroNavRow: {
                    flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 16,
                  paddingTop: 10,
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
                  heroNavTitle: {fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
                  statsFloatWrap: {paddingHorizontal: 14, marginTop: -22, marginBottom: 4 },
                  hero: {
                  backgroundColor: 'transparent',
                  paddingHorizontal: 18,
                  paddingTop: 14,
                  paddingBottom: 12,
                  flexDirection: 'row',
                  gap: 14,
                  alignItems: 'center',
  },
                  avatarWrap: {position: 'relative' },
                  cameraBadge: {
                    position: 'absolute',
                  bottom: 0,
                  right: 0,
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: T.amber,
                  borderWidth: 2,
                  borderColor: T.navy,
                  alignItems: 'center',
                  justifyContent: 'center',
  },
                  heroName: {fontSize: 19, fontWeight: '800', color: '#fff' },
                  heroSubText: {fontSize: 12, color: 'rgba(255,255,255,0.78)', marginTop: 2, fontWeight: '600' },
                  heroBadges: {flexDirection: 'row', gap: 6, marginTop: 8, flexWrap: 'wrap' },
                  badgeSeller: {
                    paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 10,
                  backgroundColor: `${T.amber}30`,
  },
                  badgeSellerText: {fontSize: 11, fontWeight: '700', color: T.amber },
                  badgeProductType: {paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
                  badgeSea: {backgroundColor: 'rgba(56, 189, 248, 0.25)' },
                  badgeAqua: {backgroundColor: 'rgba(45, 212, 191, 0.25)' },
                  badgeProductTypeText: {fontSize: 11, fontWeight: '800', color: '#E0F2FE' },
                  badgeType: {
                    paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 10,
                  backgroundColor: 'rgba(255,255,255,0.15)',
  },
                  badgeTypeText: {fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
                  badgeKyc: {
                    paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 10,
                  backgroundColor: `${T.green}40`,
  },
                  badgeKycText: {fontSize: 11, fontWeight: '700', color: '#7EDB8B' },
                  statsRow: {
                  backgroundColor: '#FFFFFF',
                  flexDirection: 'row',
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  overflow: 'hidden',
                  shadowColor: '#0A1D37',
                  shadowOffset: {width: 0, height: 6 },
                  shadowOpacity: 0.08,
                  shadowRadius: 12,
                  elevation: 4,
  },
                  statCell: {flex: 1, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center' },
                  statCellBorder: {borderRightWidth: 1, borderRightColor: T.hairline },
                  statVal: {fontSize: 14, fontWeight: '800', color: T.navy, textAlign: 'center' },
                  statLabel: {fontSize: 10, color: T.text3, marginTop: 2 },

                  sellerNoticeBanner: {
                    marginHorizontal: 16,
                  marginTop: 14,
                  padding: 14,
                  borderRadius: 14,
                  backgroundColor: `${T.navy}08`,
                  borderWidth: 1,
                  borderColor: `${T.navy}20`,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
  },
                  sellerNoticeTitle: {fontSize: 13, fontWeight: '800', color: T.navy },
                  sellerNoticeSub: {fontSize: 11, color: T.text2, marginTop: 2, lineHeight: 16 },
                  requestChangeBtn: {
                    flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: T.navy,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderRadius: 10,
  },
                  requestChangeBtnText: {fontSize: 11, fontWeight: '800', color: '#fff' },

                  accordionContainer: {padding: 16, gap: 10 },
                  accordionCard: {
                    backgroundColor: T.card,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: T.hairline,
                  overflow: 'hidden',
  },
                  accordionCardExpanded: {
                    borderColor: `${T.navy}40`,
                  shadowColor: '#0F172A',
                  shadowOffset: {width: 0, height: 2 },
                  shadowOpacity: 0.08,
                  shadowRadius: 6,
                  elevation: 3,
  },
                  accordionHeader: {
                    flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 14,
  },
                  accordionHeaderLeft: {flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
                  sectionIcon: {
                    width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: `${T.navy}10`,
                  alignItems: 'center',
                  justifyContent: 'center',
  },
                  sectionIconActive: {backgroundColor: T.navy },
                  sectionTitle: {fontSize: 14, fontWeight: '700', color: T.text1 },
                  sectionTitleActive: {color: T.navy, fontWeight: '800' },
                  chevronBadge: {
                    width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: '#F1F5F9',
                  alignItems: 'center',
                  justifyContent: 'center',
  },
                  chevronBadgeActive: {backgroundColor: T.navy },

                  accordionBody: {
                    paddingHorizontal: 14,
                  paddingBottom: 16,
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: '#F1F5F9',
  },
                  formContent: {gap: 8 },
                  helperNotice: {fontSize: 12, color: T.text3, marginBottom: 6, fontWeight: '600' },

                  labelTitle: {fontSize: 12, fontWeight: '700', color: T.text2, marginTop: 4, marginBottom: 4 },
                  pillRow: {flexDirection: 'row', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
                  pillOption: {
                    height: 36,
                  borderRadius: 10,
                  backgroundColor: '#F1F5F9',
                  borderWidth: 1.5,
                  borderColor: '#CBD5E1',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 12,
  },
                  pillOptionActive: {backgroundColor: T.navy, borderColor: T.navy },
                  pillText: {fontSize: 12, fontWeight: '700', color: T.text2 },
                  pillTextActive: {color: '#FFFFFF', fontWeight: '800' },

                  selectBtn: {
                    height: 44,
                  borderRadius: 10,
                  borderWidth: 1.5,
                  borderColor: '#CBD5E1',
                  backgroundColor: '#F8FAFC',
                  paddingHorizontal: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
  },
                  selectBtnText: {fontSize: 13, fontWeight: '600', color: T.text1 },
                  readOnlyRoleBox: {
                    height: 42,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  backgroundColor: '#F1F5F9',
                  paddingHorizontal: 12,
                  justifyContent: 'center',
                  marginBottom: 6,
  },
                  readOnlyRoleText: {fontSize: 12, fontWeight: '700', color: T.navy },
                  gridRow: {flexDirection: 'row', gap: 10 },

                  readOnlyInfoRow: {
                    flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: '#F1F5F9',
  },
                  readOnlyKey: {fontSize: 12, fontWeight: '600', color: T.text2 },
                  readOnlyVal: {fontSize: 13, fontWeight: '800', color: T.text1 },
                  readOnlyValuePill: {
                    backgroundColor: `${T.navy}10`,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 8,
  },
                  readOnlyValuePillText: {fontSize: 12, fontWeight: '800', color: T.navy },

                  callBranchCardBtn: {
                    marginTop: 8,
                  height: 42,
                  borderRadius: 10,
                  borderWidth: 1.5,
                  borderColor: T.navy,
                  backgroundColor: `${T.navy}08`,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
  },
                  callBranchCardBtnText: {fontSize: 13, fontWeight: '800', color: T.navy },

                  emptyReadOnlyBox: {
                    padding: 12,
                  borderRadius: 10,
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
  },
                  emptyReadOnlyText: {fontSize: 12, color: T.text2, lineHeight: 17 },

                  requestInlineLink: {marginTop: 8, paddingVertical: 4 },
                  requestInlineLinkText: {fontSize: 12, fontWeight: '700', color: T.navy },

                  chipGrid: {flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
                  productChip: {
                    paddingHorizontal: 12,
                  paddingVertical: 7,
                  borderRadius: 18,
                  backgroundColor: '#F1F5F9',
                  borderWidth: 1,
                  borderColor: '#CBD5E1',
  },
                  productChipActive: {backgroundColor: `${T.navy}12`, borderColor: T.navy },
                  productChipText: {fontSize: 12, fontWeight: '700', color: T.text2 },
                  productChipTextActive: {color: T.navy, fontWeight: '800' },

                  kycStatusBanner: {
                    backgroundColor: '#F8FAFC',
                  padding: 10,
                  borderRadius: 10,
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 4,
  },
                  kycStatusText: {fontSize: 12, fontWeight: '700', color: T.text2 },

                  docItemRow: {
                    flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  padding: 10,
                  borderRadius: 8,
                  backgroundColor: '#F8FAFC',
                  borderWidth: 1,
                  borderColor: '#E2E8F0',
  },
                  docItemName: {flex: 1, fontSize: 12, fontWeight: '700', color: T.text1 },
                  docItemStatus: {fontSize: 11, fontWeight: '800', color: T.green },

                  toggleRow: {
                    flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: '#F1F5F9',
  },
                  toggleText: {fontSize: 13, fontWeight: '600', color: T.text1 },

                  requestProfileChangeCard: {
                    flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 14,
                  backgroundColor: T.card,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: `${T.navy}30`,
                  marginTop: 6,
  },
                  requestProfileChangeTitle: {fontSize: 13, fontWeight: '800', color: T.navy },
                  requestProfileChangeSub: {fontSize: 11, color: T.text2, marginTop: 2 },
                  versionFooter: {alignItems: 'center', paddingVertical: 14 },
                  versionFooterText: {fontSize: 12, fontWeight: '700', color: T.text3 },

                  modalOverlay: {flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
                  modalSheet: {
                    backgroundColor: '#FFFFFF',
                  borderTopLeftRadius: 24,
                  borderTopRightRadius: 24,
                  maxHeight: '70%',
                  padding: 20,
  },
                  modalHeader: {
                    flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 14,
  },
                  modalTitle: {fontSize: 16, fontWeight: '800', color: T.navy },
                  closeBtn: {padding: 6 },
                  closeBtnText: {fontSize: 16, color: T.text3, fontWeight: '800' },
                  stateItem: {
                    paddingVertical: 14,
                  paddingHorizontal: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: '#F1F5F9',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
  },
                  stateItemActive: {backgroundColor: `${T.navy}08` },
                  stateItemText: {fontSize: 14, color: T.text1, fontWeight: '600' },
                  stateItemTextActive: {fontWeight: '800', color: T.navy },
});
