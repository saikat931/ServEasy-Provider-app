import React from 'react';
import { KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from 'react-native';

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
