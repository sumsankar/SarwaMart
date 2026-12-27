import { useState, useEffect, useRef, useCallback } from 'react';
import { Keyboard, LayoutChangeEvent, Platform } from 'react-native';

/**
 * Tracks soft keyboard height and computes the exact extra bottom inset needed on Android.
 * - On Android 15+ (edge-to-edge), `windowSoftInputMode="adjustResize"` often does not shrink
 *   the React Native root view, so `effectiveBottomInset` returns the full keyboard height.
 * - On Android <= 14 where `adjustResize` already shrinks the window, `osShrunk` accounts for
 *   that resize so we never double-pad.
 * - On iOS, `KeyboardAvoidingView behavior="padding"` handles resizing natively, so
 *   `effectiveBottomInset` stays 0 while `keyboardVisible` / `keyboardHeight` remain accurate.
 */
export function useKeyboardInset() {
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [effectiveBottomInset, setEffectiveBottomInset] = useState(0);

  const maxContainerHeightRef = useRef(0);
  const currentContainerHeightRef = useRef(0);
  const rawKbHeightRef = useRef(0);

  const recomputeInset = useCallback((rawKbH: number) => {
    if (Platform.OS !== 'android' || rawKbH <= 0) {
      setEffectiveBottomInset(0);
      return;
    }
    const maxH = maxContainerHeightRef.current;
    const curH = currentContainerHeightRef.current;
    const osShrunk = maxH > 0 && curH > 0 ? Math.max(0, maxH - curH) : 0;
    // If OS / MainActivity already shrank the container by most of the keyboard height
    // (within ~48dp for system navigation bar variance), add 0 to prevent double-padding.
    // Otherwise (e.g. Android <Modal> Dialog windows or edge-to-edge OEMs), pad the remainder.
    const remaining = Math.max(0, rawKbH - osShrunk);
    setEffectiveBottomInset(remaining > 48 ? remaining : 0);
  }, []);

  const onContainerLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      currentContainerHeightRef.current = h;
      if (rawKbHeightRef.current === 0 && h > maxContainerHeightRef.current) {
        maxContainerHeightRef.current = h;
      }
      if (rawKbHeightRef.current > 0) {
        recomputeInset(rawKbHeightRef.current);
      }
    },
    [recomputeInset]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, e => {
      const h = e?.endCoordinates?.height || 0;
      rawKbHeightRef.current = h;
      setKeyboardHeight(h);
      recomputeInset(h);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      rawKbHeightRef.current = 0;
      setKeyboardHeight(0);
      setEffectiveBottomInset(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [recomputeInset]);

  return {
    keyboardVisible: keyboardHeight > 0,
    keyboardHeight,
    effectiveBottomInset,
    onContainerLayout,
  };
}
