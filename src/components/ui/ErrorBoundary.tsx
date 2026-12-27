import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { telemetry } from '../../services/telemetryService';
import { T } from '../../constants/tokens';
import { APP_VERSION_LABEL } from '../../constants/appVersion';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    telemetry.recordError(error, 'react_error_boundary');
    if (info?.componentStack) {
      telemetry.trackEvent(
        'ui_crash_boundary',
        { component: info.componentStack.trim().split('\n')[0]?.slice(0, 80) || 'unknown' },
        'error'
      );
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleShare = () => {
    telemetry.shareDiagnosticReport().catch(() => {});
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <View style={styles.wrap}>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>SARWAMART RECOVERY</Text>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.body}>
            The issue has been automatically logged for our engineering team. Tap Try Again to
            continue, or share the diagnostic report with your branch officer.
          </Text>
          <View style={styles.metaBox}>
            <Text style={styles.metaText} numberOfLines={3}>
              {this.state.errorMessage}
            </Text>
            <Text style={styles.versionText}>{APP_VERSION_LABEL}</Text>
          </View>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={this.handleShare}>
              <Text style={styles.secondaryText}>Share Report</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={this.handleRetry}>
              <Text style={styles.primaryText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: '#0A2758',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    gap: 12,
  },
  eyebrow: { fontSize: 10.5, fontWeight: '900', color: T.amber, letterSpacing: 1 },
  title: { fontSize: 20, fontWeight: '900', color: T.navy },
  body: { fontSize: 13.5, color: T.text2, lineHeight: 20 },
  metaBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 6,
  },
  metaText: { fontSize: 12, color: T.danger, fontWeight: '600' },
  versionText: { fontSize: 11, color: T.text3, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  secondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: T.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 13.5, fontWeight: '800', color: T.navy },
  primaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: T.amber,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontSize: 13.5, fontWeight: '900', color: '#FFFFFF' },
});
