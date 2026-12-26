import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Logo } from '../../components/ui/Logo';
import { Icon } from '../../components/ui/Icon';
import { T } from '../../constants/tokens';
import { useAppStore } from '../../store/appStore';
import { registrationService } from '../../services/registrationService';

type Props = NativeStackScreenProps<RootStackParams, 'UnderReview'>;

const VERIFICATION_STAGES = [
  {
    step: 1,
    title: 'Application Submitted',
    desc: 'Your business profile and details are safely received',
    statusLabel: 'Completed',
    state: 'done' as const,
  },
  {
    step: 2,
    title: 'Branch Desk Verification',
    desc: 'Our desk team is reviewing your trading identity & branch',
    statusLabel: 'In Progress',
    state: 'active' as const,
  },
  {
    step: 3,
    title: 'Trade Account Activated',
    desc: 'Unlock live listings, bulk orders, bidding & direct deals',
    statusLabel: 'Next',
    state: 'upcoming' as const,
  },
];

export const UnderReviewScreen: React.FC<Props> = ({ navigation }) => {
  const {
    user,
    token,
    registeredPhone,
    apiBaseUrl,
    setRegistrationStatus,
    setRole,
    setLoggedIn,
    showToast,
    logout,
  } = useAppStore();

  const [checking, setChecking] = useState(false);
  const [lastCheckedLabel, setLastCheckedLabel] = useState<string | null>(null);

  const displayName = (user?.name || user?.fullName || '').trim();
  const displayPhone =
    registeredPhone || user?.phoneNumber || user?.phone || user?.mobile || '';
  const displayRole = user?.role || user?.tradeRole || '';
  const displayBranch = user?.branchName || '';

  const goToPublic = () =>
    navigation.reset({ index: 0, routes: [{ name: 'PublicLanding' }] });

  const handleCheckStatus = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    try {
      const tok =
        token ||
        (await AsyncStorage.getItem('sm_access_token')) ||
        (await AsyncStorage.getItem('sm_auth_token'));

      if (!tok) {
        showToast('Please sign in again to check your status.', 'info');
        setChecking(false);
        return;
      }

      const statusRes = await registrationService.fetchRegistrationStatus(apiBaseUrl, tok);
      const statusLower = String(statusRes?.status || '').toLowerCase();

      if (statusLower === 'active') {
        setRegistrationStatus('Active');
        setLoggedIn(true);
        const targetRole =
          String(statusRes?.role || displayRole || '').toLowerCase() === 'buyer'
            ? 'buyer'
            : 'seller';
        setRole(targetRole);
        showToast('Your account is approved! Welcome to SarwaMart.', 'success');
        navigation.reset({
          index: 0,
          routes: [{ name: targetRole === 'buyer' ? 'BuyerTabs' : 'SellerTabs' }],
        });
        return;
      }

      if (statusLower === 'rejected') {
        setRegistrationStatus('Rejected');
        showToast('Changes requested on your application. Please review.', 'info');
        navigation.reset({ index: 0, routes: [{ name: 'BusinessProfile' }] });
        return;
      }

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      setLastCheckedLabel(`Checked at ${timeStr}`);
      showToast('Still under review — we will notify you once approved.', 'info');
    } catch {
      showToast('Unable to check status right now. Please try again.', 'error');
    } finally {
      setChecking(false);
    }
  }, [
    checking,
    token,
    apiBaseUrl,
    displayRole,
    navigation,
    setRegistrationStatus,
    setLoggedIn,
    setRole,
    showToast,
  ]);

  const handleSupportPress = () => {
    const branchLine = displayBranch
      ? `Your assigned branch (${displayBranch}) handles your onboarding verification.`
      : 'Your nearest SarwaMart branch team handles your onboarding verification.';
    Alert.alert(
      'SarwaMart Support Desk',
      `${branchLine}\n\nVerification usually takes under 24 hours. You will be notified via SMS and app notification as soon as your account is active.`,
      [{ text: 'Got it', style: 'default' }]
    );
  };

  const handleLogout = async () => {
    await logout();
    goToPublic();
  };

  const hasSummaryInfo = Boolean(
    displayName || displayPhone || displayRole || displayBranch
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={checking}
            onRefresh={handleCheckStatus}
            tintColor="#FFFFFF"
            colors={[T.navy, T.amber]}
          />
        }
      >
        {/* 1. Curved Royal Marine Navy Hero Crest */}
        <LinearGradient
          colors={['#0A3A82', '#104698', '#0A2758']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCrest}
        >
          <SafeAreaView edges={['top']} style={styles.heroSafe}>
            {/* Top Bar: Logo Capsule + Amber Status Pill */}
            <View style={styles.topRow}>
              <View style={styles.logoCapsule}>
                <Logo width={112} />
              </View>

              <View style={styles.statusHeaderPill}>
                <View style={styles.liveDot} />
                <Text style={styles.statusHeaderPillText}>Under Review</Text>
              </View>
            </View>

            {/* Center Emblem + Headline */}
            <View style={styles.heroCenter}>
              <View style={styles.emblemOuterRing}>
                <LinearGradient
                  colors={['#FCD34D', '#FFA000']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.emblemCore}
                >
                  <Icon name="shield" size={32} color="#FFFFFF" />
                </LinearGradient>
              </View>

              <Text style={styles.heroEyebrow}>APPLICATION RECEIVED</Text>
              <Text style={styles.heroTitle}>Account Under Review</Text>
              <Text style={styles.heroSub}>
                {displayName
                  ? `Thank you, ${displayName}! Our SarwaMart desk team is verifying your business profile.`
                  : 'Thank you for registering! Our SarwaMart desk team is verifying your business profile.'}
              </Text>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* 2. Floating Main Content */}
        <View style={styles.body}>
          {/* Verification Progress Timeline Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <View style={styles.cardIconPill}>
                  <Icon name="clock" size={15} color={T.navy} />
                </View>
                <View>
                  <Text style={styles.cardTitle}>Verification Progress</Text>
                  {lastCheckedLabel ? (
                    <Text style={styles.cardSubMeta}>{lastCheckedLabel}</Text>
                  ) : (
                    <Text style={styles.cardSubMeta}>Pull down or tap below to refresh</Text>
                  )}
                </View>
              </View>

              <TouchableOpacity
                onPress={handleCheckStatus}
                disabled={checking}
                style={styles.refreshMiniBtn}
                activeOpacity={0.8}
                accessibilityLabel="Refresh status"
              >
                {checking ? (
                  <ActivityIndicator size="small" color={T.navy} />
                ) : (
                  <Icon name="refresh" size={14} color={T.navy} />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.timelineWrap}>
              {VERIFICATION_STAGES.map((stage, idx) => {
                const isDone = stage.state === 'done';
                const isActive = stage.state === 'active';
                const isLast = idx === VERIFICATION_STAGES.length - 1;

                return (
                  <View key={stage.step} style={styles.timelineRow}>
                    {/* Left Node + Connector */}
                    <View style={styles.timelineRail}>
                      <View
                        style={[
                          styles.stageNode,
                          isDone && styles.stageNodeDone,
                          isActive && styles.stageNodeActive,
                        ]}
                      >
                        {isDone ? (
                          <Icon name="check" size={14} color="#FFFFFF" />
                        ) : isActive ? (
                          <Icon name="clock" size={14} color="#FFFFFF" />
                        ) : (
                          <Text style={styles.stageNodeNum}>{stage.step}</Text>
                        )}
                      </View>
                      {!isLast && (
                        <View
                          style={[
                            styles.stageConnector,
                            isDone && styles.stageConnectorDone,
                          ]}
                        />
                      )}
                    </View>

                    {/* Right Stage Content */}
                    <View
                      style={[
                        styles.stageContent,
                        isActive && styles.stageContentActive,
                        !isLast && { marginBottom: 12 },
                      ]}
                    >
                      <View style={styles.stageTopLine}>
                        <Text
                          style={[
                            styles.stageTitle,
                            isActive && styles.stageTitleActive,
                            !isDone && !isActive && styles.stageTitleMuted,
                          ]}
                        >
                          {stage.title}
                        </Text>

                        <View
                          style={[
                            styles.stagePill,
                            isDone && styles.stagePillDone,
                            isActive && styles.stagePillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.stagePillText,
                              isDone && styles.stagePillTextDone,
                              isActive && styles.stagePillTextActive,
                            ]}
                          >
                            {stage.statusLabel}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.stageDesc}>{stage.desc}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>

          {/* Submitted Profile Snapshot (when details are available) */}
          {hasSummaryInfo && (
            <View style={styles.card}>
              <View style={styles.snapshotHeader}>
                <View style={[styles.cardIconPill, { backgroundColor: '#ECFDF5' }]}>
                  <Icon name="checkCircle" size={15} color={T.green} />
                </View>
                <Text style={styles.cardTitle}>Submitted Profile Summary</Text>
              </View>

              <View style={styles.snapshotGrid}>
                {Boolean(displayName) && (
                  <View style={styles.snapshotItem}>
                    <Text style={styles.snapshotLabel}>APPLICANT</Text>
                    <Text style={styles.snapshotValue} numberOfLines={1}>
                      {displayName}
                    </Text>
                  </View>
                )}

                {Boolean(displayPhone) && (
                  <View style={styles.snapshotItem}>
                    <Text style={styles.snapshotLabel}>MOBILE</Text>
                    <Text style={styles.snapshotValue} numberOfLines={1}>
                      +91 {displayPhone.replace(/^\+?91/, '')}
                    </Text>
                  </View>
                )}

                {Boolean(displayRole) && (
                  <View style={styles.snapshotItem}>
                    <Text style={styles.snapshotLabel}>TRADING ROLE</Text>
                    <Text style={styles.snapshotValue} numberOfLines={1}>
                      {displayRole.charAt(0).toUpperCase() + displayRole.slice(1)}
                    </Text>
                  </View>
                )}

                {Boolean(displayBranch) && (
                  <View style={styles.snapshotItem}>
                    <Text style={styles.snapshotLabel}>ASSIGNED BRANCH</Text>
                    <Text style={styles.snapshotValue} numberOfLines={1}>
                      {displayBranch}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* Turnaround & Notification Info Card */}
          <LinearGradient
            colors={['#EFF6FF', '#F8FAFC']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.noticeCard}
          >
            <View style={styles.noticeIconWrap}>
              <Icon name="bell" size={18} color={T.navy} />
            </View>
            <View style={styles.noticeBody}>
              <Text style={styles.noticeTitle}>Usually approved under 24 hours</Text>
              <Text style={styles.noticeText}>
                You will receive an instant notification and SMS once your trade account is activated.
              </Text>
            </View>
          </LinearGradient>

          {/* Primary & Secondary Actions */}
          <View style={styles.actionsBlock}>
            <TouchableOpacity
              onPress={handleCheckStatus}
              disabled={checking}
              style={[styles.ctaWrap, checking && { opacity: 0.7 }]}
              activeOpacity={0.88}
            >
              <LinearGradient
                colors={['#FFA000', '#E58E00']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaGradient}
              >
                {checking ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Icon name="refresh" size={16} color="#FFFFFF" />
                )}
                <Text style={styles.ctaText}>
                  {checking ? 'Checking Approval Status…' : 'Check Approval Status'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={goToPublic}
              style={styles.secondaryCta}
              activeOpacity={0.85}
            >
              <Icon name="store" size={16} color={T.navy} />
              <Text style={styles.secondaryCtaText}>Browse Live Marketplace →</Text>
            </TouchableOpacity>

            <View style={styles.utilityRow}>
              <TouchableOpacity
                onPress={handleSupportPress}
                style={styles.utilityPill}
                activeOpacity={0.8}
              >
                <Icon name="help" size={14} color={T.navy} />
                <Text style={styles.utilityText}>Support Desk</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleLogout}
                style={[styles.utilityPill, styles.logoutPill]}
                activeOpacity={0.8}
              >
                <Icon name="logout" size={14} color={T.danger} />
                <Text style={[styles.utilityText, { color: T.danger }]}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  scrollContent: { paddingBottom: 36 },

  // Curved Royal Marine Navy Hero Crest
  heroCrest: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingBottom: 42,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
  },
  heroSafe: {
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  statusHeaderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 160, 0, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(252, 211, 77, 0.55)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FCD34D',
  },
  statusHeaderPillText: {
    color: '#FEF3C7',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },

  heroCenter: {
    alignItems: 'center',
    paddingHorizontal: 8,
    gap: 8,
  },
  emblemOuterRing: {
    width: 82,
    height: 82,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emblemCore: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFA000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  heroEyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FCD34D',
    letterSpacing: 1.1,
  },
  heroTitle: {
    fontSize: 25,
    fontWeight: '900',
    color: '#FFFFFF',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  heroSub: {
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.86)',
    textAlign: 'center',
    lineHeight: 19.5,
    maxWidth: 320,
  },

  // Floating Content Body
  body: {
    paddingHorizontal: 16,
    marginTop: -24,
    gap: 14,
  },

  card: {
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
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  cardIconPill: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: T.text1,
    letterSpacing: -0.2,
  },
  cardSubMeta: {
    fontSize: 11.5,
    color: T.text3,
    fontWeight: '500',
    marginTop: 1,
  },
  refreshMiniBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // 3-Stage Vertical Timeline
  timelineWrap: { paddingTop: 2 },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  timelineRail: {
    width: 30,
    alignItems: 'center',
  },
  stageNode: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageNodeDone: {
    backgroundColor: T.green,
  },
  stageNodeActive: {
    backgroundColor: T.amber,
    shadowColor: '#FFA000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 3,
  },
  stageNodeNum: {
    fontSize: 12,
    fontWeight: '800',
    color: T.text3,
  },
  stageConnector: {
    flex: 1,
    width: 2,
    backgroundColor: '#E2E8F0',
    marginVertical: 4,
    minHeight: 18,
  },
  stageConnectorDone: {
    backgroundColor: '#86EFAC',
  },

  stageContent: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    gap: 4,
  },
  stageContentActive: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  stageTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stageTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: T.text1,
  },
  stageTitleActive: {
    color: '#92400E',
  },
  stageTitleMuted: {
    color: T.text2,
  },
  stageDesc: {
    fontSize: 12,
    color: T.text2,
    lineHeight: 17,
  },
  stagePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  stagePillDone: {
    backgroundColor: '#DCFCE7',
  },
  stagePillActive: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  stagePillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: T.text3,
  },
  stagePillTextDone: {
    color: T.green,
  },
  stagePillTextActive: {
    color: '#B45309',
  },

  // Profile Snapshot
  snapshotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  snapshotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  snapshotItem: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    gap: 2,
  },
  snapshotLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: T.text3,
    letterSpacing: 0.6,
  },
  snapshotValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: T.text1,
  },

  // Turnaround Notice Card
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  noticeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  noticeBody: { flex: 1, gap: 2 },
  noticeTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: T.navy,
  },
  noticeText: {
    fontSize: 12,
    color: T.text2,
    lineHeight: 17,
  },

  // Actions
  actionsBlock: { gap: 10, marginTop: 2 },
  ctaWrap: {
    borderRadius: 15,
    overflow: 'hidden',
    shadowColor: '#E58E00',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 4,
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
  secondaryCta: {
    height: 52,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryCtaText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: T.navy,
  },
  utilityRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  utilityPill: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  logoutPill: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  utilityText: {
    fontSize: 13,
    fontWeight: '700',
    color: T.navy,
  },
});
