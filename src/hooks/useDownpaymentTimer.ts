import { useState, useEffect } from 'react';
import { expireDeal } from '../services/negotiationService';

export interface DownpaymentTimerState {
  mins: number;
  secs: number;
  expired: boolean;
  formattedTime: string;
  totalSecondsLeft: number;
}

export function useDownpaymentTimer(
  acceptedAt: string | number | null | undefined,
  dealId?: string,
  token?: string | null,
  apiBaseUrl?: string
): DownpaymentTimerState {
  const [timerState, setTimerState] = useState<DownpaymentTimerState>({
    mins: 60,
    secs: 0,
    expired: false,
    formattedTime: '60:00',
    totalSecondsLeft: 3600,
  });

  useEffect(() => {
    if (!acceptedAt) {
      return;
    }

    const startTime = typeof acceptedAt === 'string' ? new Date(acceptedAt).getTime() : Number(acceptedAt);
    const validStartTime = isNaN(startTime) ? Date.now() : startTime;
    const expiryTime = validStartTime + 60 * 60 * 1000; // 60 minutes window

    const calcState = (): DownpaymentTimerState => {
      const now = Date.now();
      const diff = expiryTime - now;

      if (diff <= 0) {
        return {
          mins: 0,
          secs: 0,
          expired: true,
          formattedTime: '00:00',
          totalSecondsLeft: 0,
        };
      }

      const totalSecondsLeft = Math.floor(diff / 1000);
      const mins = Math.floor(totalSecondsLeft / 60);
      const secs = totalSecondsLeft % 60;
      const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      return {
        mins,
        secs,
        expired: false,
        formattedTime,
        totalSecondsLeft,
      };
    };

    setTimerState(calcState());

    const interval = setInterval(async () => {
      const currentState = calcState();
      setTimerState(currentState);

      if (currentState.expired) {
        clearInterval(interval);
        if (dealId && apiBaseUrl) {
          try {
            console.log(`[useDownpaymentTimer] ⏱ Deal ${dealId} expired. Triggering expiration API.`);
            await expireDeal(token || null, apiBaseUrl, dealId);
          } catch (err) {
            console.warn('[useDownpaymentTimer] Error expiring deal:', err);
          }
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [acceptedAt, dealId, token, apiBaseUrl]);

  return timerState;
}
