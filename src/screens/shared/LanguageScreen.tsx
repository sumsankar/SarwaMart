import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { AppBar } from '../../components/ui/AppBar';
import { Icon } from '../../components/ui/Icon';
import { RoleBottomBar } from '../../components/ui/RoleBottomBar';
import { T } from '../../constants/tokens';
import { useI18n } from '../../constants/i18n';
import { useT } from '../../i18n';

export const LanguageScreen: React.FC = () => {
  const nav = useNavigation<any>();
  const { lang, setLang } = useI18n();
  const t = useT();

  const languages = [
    { code: 'en', label: 'English', native: 'English', region: 'All India', badge: 'EN' },
    { code: 'te', label: 'Telugu', native: 'తెలుగు', region: 'Andhra Pradesh, Telangana', badge: 'తె' },
    { code: 'hi', label: 'Hindi', native: 'हिन्दी', region: 'North & Central India', badge: 'हि' },
  ];

  return (
    <View style={styles.container}>
      <AppBar />

      {/* Curved Royal Marine Navy Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCrest}
      >
        <View style={styles.crestTopRow}>
          <TouchableOpacity
            onPress={() => nav.goBack()}
            style={styles.backGlassBtn}
            activeOpacity={0.8}
          >
            <Icon name="chevronL" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.crestEyebrow}>{t('APP PREFERENCES')}</Text>
            <Text style={styles.crestTitle}>{t('Choose Language')}</Text>
          </View>
          <View style={styles.globePill}>
            <Icon name="globe" size={16} color="#FCD34D" />
          </View>
        </View>
        <Text style={styles.crestSub}>
          {t('Switch between English, Telugu and Hindi anytime.')}
        </Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.list}>
          {languages.map(l => {
            const active = lang === l.code;
            return (
              <TouchableOpacity
                key={l.code}
                activeOpacity={0.85}
                onPress={() => setLang(l.code as 'en' | 'te' | 'hi')}
                style={[styles.cardWrap, active && styles.cardWrapActive]}
              >
                {active ? (
                  <LinearGradient
                    colors={['#0A3A82', '#144FA4']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cardInner}
                  >
                    <View style={styles.scriptBadgeActive}>
                      <Text style={styles.scriptBadgeTextActive}>{l.badge}</Text>
                    </View>
                    <View style={styles.rowLeft}>
                      <Text style={[styles.nativeLabel, { color: '#FFFFFF' }]}>{l.native}</Text>
                      <Text style={[styles.engLabel, { color: 'rgba(255,255,255,0.86)' }]}>
                        {l.label} · {l.region}
                      </Text>
                    </View>
                    <View style={styles.checkCircleActive}>
                      <Icon name="check" size={14} color={T.navy} />
                    </View>
                  </LinearGradient>
                ) : (
                  <View style={styles.cardInner}>
                    <View style={styles.scriptBadgeIdle}>
                      <Text style={styles.scriptBadgeTextIdle}>{l.badge}</Text>
                    </View>
                    <View style={styles.rowLeft}>
                      <Text style={styles.nativeLabel}>{l.native}</Text>
                      <Text style={styles.engLabel}>
                        {l.label} · {l.region}
                      </Text>
                    </View>
                    <View style={styles.radioIdle} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.footerCard}>
          <Icon name="info" size={15} color={T.navy} />
          <Text style={styles.footer}>
            {t('More regional coastal languages (Tamil, Malayalam, Kannada, Odia) coming soon.')}
          </Text>
        </View>
      </ScrollView>
      <RoleBottomBar />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  heroCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 10,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  crestTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
  crestEyebrow: { fontSize: 9.5, fontWeight: '900', color: '#FCD34D', letterSpacing: 0.9 },
  crestTitle: { fontSize: 21, fontWeight: '900', color: '#FFFFFF' },
  globePill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crestSub: { fontSize: 12.5, color: 'rgba(255,255,255,0.85)', lineHeight: 18 },

  scroll: { padding: 16, gap: 16 },
  list: { gap: 11 },
  cardWrap: {
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardWrapActive: {
    borderColor: 'transparent',
    shadowColor: '#0A3A82',
    shadowOpacity: 0.2,
    elevation: 4,
  },
  cardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 13,
  },
  scriptBadgeIdle: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scriptBadgeActive: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scriptBadgeTextIdle: { fontSize: 16, fontWeight: '900', color: T.navy },
  scriptBadgeTextActive: { fontSize: 16, fontWeight: '900', color: '#FFFFFF' },
  rowLeft: { flex: 1, gap: 2 },
  nativeLabel: { fontSize: 18, fontWeight: '900', color: T.text1 },
  engLabel: { fontSize: 12, fontWeight: '600', color: T.text2 },
  checkCircleActive: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioIdle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
  },
  footerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    padding: 13,
  },
  footer: { flex: 1, fontSize: 12, color: T.text2, fontWeight: '600', lineHeight: 17 },
});
