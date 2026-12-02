import React, { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from 'react-native';

/**
 * Tracks whether the virtual soft keyboard is currently open.
 */
export function useKeyboardVisible(): boolean {
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return isKeyboardVisible;
}

interface KeyboardViewProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  keyboardVerticalOffset?: number;
  enabled?: boolean;
  behavior?: 'height' | 'position' | 'padding';
  pointerEvents?: 'box-none' | 'none' | 'box-only' | 'auto';
}

/**
 * Shared cross-platform KeyboardAvoidingView wrapper.
 * Uses 'padding' on both iOS and Android so modals and form screens stay clear of the keyboard.
 */
export const KeyboardView: React.FC<KeyboardViewProps> = ({
  children,
  style,
  keyboardVerticalOffset = 0,
  enabled = true,
  behavior,
  pointerEvents,
}) => {
  return (
    <KeyboardAvoidingView
      behavior={behavior ?? (Platform.OS === 'ios' ? 'padding' : 'padding')}
      keyboardVerticalOffset={keyboardVerticalOffset}
      enabled={enabled}
      pointerEvents={pointerEvents}
      style={[{ flex: 1 }, style]}
    >
      {children}
    </KeyboardAvoidingView>
  );
};
