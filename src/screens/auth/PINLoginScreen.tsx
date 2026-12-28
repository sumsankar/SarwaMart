import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import LinearGradient from 'react-native-linear-gradient';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Logo } from '../../components/ui/Logo';
import { Avatar } from '../../components/ui/Avatar';
import { PINDots } from '../../components/ui/PINDots';
import { Keypad } from '../../components/ui/Keypad';
import { Icon } from '../../components/ui/Icon';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';

type Props = NativeStackScreenProps<RootStackParams, 'PINLogin'>;

export const PINLoginScreen: React.FC<Props> = ({ navigation }) => {
  const t = useT();
  const [pin, setPin] = useState('');
  const { role, user, registeredPhone, setLoggedIn } = useAppStore();

  const displayName = user?.name || user?.fullName || 'Welcome Back';
  const displayPhone =
    registeredPhone || user?.phoneNumber || user?.phone || '9876543210';

  const handleKey = (k: string) => {
    if (k === '⌫') {
      setPin(p => p.slice(0, -1));
      return;
    }
    if (pin.length >= 6) return;
    const next = pin + k;
    setPin(next);
    if (next.length === 6) {
      setTimeout(() => {
        setLoggedIn(true);
        navigation.replace(role === 'buyer' ? 'BuyerTabs' : 'SellerTabs');
      }, 200);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#0A3A82" />

      {/* Curved Royal Marine Navy Hero Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <SafeAreaView edges={['top']} style={styles.heroSafe}>
          <View style={styles.topRow}>
            <View style={styles.logoCapsule}>
              <Logo width={108} />
            </View>
            <View style={styles.securePill}>
              <Icon name="shield" size={12} color="#FEF3C7" />
              <Text style={styles.securePillText}>{t('Quick PIN')}</Text>
            </View>
          </View>

          <View style={styles.profileHeader}>
            <Avatar name={displayName} size={66} bg={T.amber} />
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.phone}>
              +91 {displayPhone.replace(/^\+?91/, '').replace(/(\d{5})(\d{5})/, '$1 $2')}
            </Text>
          </View>
        </SafeAreaView>
      </LinearGradient>

      {/* PIN Card + Keypad */}
      <View style={styles.body}>
        <View style={styles.pinCard}>
          <Text style={styles.pinLabel}>{t('ENTER YOUR 6-DIGIT PIN')}</Text>
          <PINDots value={pin} length={6} />
          <Text style={styles.bio}>{t('Face ID / Fingerprint available')}</Text>
        </View>

        <SafeAreaView edges={['bottom']} style={styles.bottom}>
          <Keypad onKey={handleKey} />
          <View style={styles.links}>
            <TouchableOpacity
              onPress={() => navigation.navigate('MobileEntry', { mode: 'login' })}
              activeOpacity={0.75}
            >
              <Text style={styles.link}>{t('Forgot PIN? Use OTP')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('MobileEntry', { mode: 'login' })}
              activeOpacity={0.75}
            >
              <Text style={styles.link}>{t('Switch Account')}</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingBottom: 38,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 6,
  },
  heroSafe: { paddingHorizontal: 18, paddingTop: 10, gap: 16 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logoCapsule: {
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  securePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,160,0,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(252,211,77,0.5)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  securePillText: { fontSize: 11, fontWeight: '800', color: '#FEF3C7' },
  profileHeader: { alignItems: 'center', gap: 5 },
  name: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
  phone: { fontSize: 13.5, fontWeight: '600', color: 'rgba(255,255,255,0.82)' },

  body: {
    flex: 1,
    paddingHorizontal: 16,
    marginTop: -22,
    justifyContent: 'space-between',
    paddingBottom: 16,
  },
  pinCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    gap: 14,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  pinLabel: { fontSize: 11, fontWeight: '800', color: T.text3, letterSpacing: 0.8 },
  bio: { fontSize: 12.5, fontWeight: '600', color: T.text3 },

  bottom: { gap: 16 },
  links: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  link: { color: T.navy, fontSize: 13, fontWeight: '800' },
});
