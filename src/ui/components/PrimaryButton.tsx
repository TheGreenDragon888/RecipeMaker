// PRESENTATION LAYER: the full-width accent button ("Find recipes with 8 ingredients" plus an arrow, "Use
// Ingredients"). It can be outlined instead ("Return to Pantry" beside "Use Ingredients" on Recipe detail), and
// compact: the board's 14 px footer label, centered so it can wrap onto two lines.
import React from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { PressableScale } from './PressableScale';
import { colors, fonts, fontSize, outlineWidth, radii, spacing } from '../theme';
import { Icon } from './Icon';

type Props = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Adds the mockup's trailing arrow icon. Screen readers hear only the label. */
  showArrow?: boolean;
  /** Filled with the accent (the default), or outlined on the surface color. */
  variant?: 'filled' | 'outlined';
  /** The footer's smaller label, centered so a long one wraps instead of being cut off. */
  compact?: boolean;
  /** What the button does, for screen readers, when the label alone doesn't say. */
  hint?: string;
  /** Layout toward the parent, such as sharing a row with another button. */
  wrapperStyle?: StyleProp<ViewStyle>;
};

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  showArrow = false,
  variant = 'filled',
  compact = false,
  hint,
  wrapperStyle,
}: Props) {
  const outlined = variant === 'outlined';
  return (
    <PressableScale
      size="button"
      wrapperStyle={wrapperStyle}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      // Android fades the button as one picture, not its fill and label separately (see AGENTS.md §5.2).
      needsOffscreenAlphaCompositing
      style={({ pressed }) => [
        styles.button,
        outlined && styles.outlined,
        compact && styles.compact,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, outlined && styles.outlinedLabel, compact && styles.compactLabel]}>{label}</Text>
      {showArrow ? <Icon name="arrowRight" size={18} color={colors.onAccent} strokeWidth={2} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radii.lg,
    backgroundColor: colors.accent,
  },
  outlined: { borderWidth: outlineWidth, borderColor: colors.border, backgroundColor: colors.surface },
  // The board's footer buttons: as tall as the 52 px bookmark button, with 8 px at the sides.
  compact: { minHeight: 52, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  label: { color: colors.onAccent, fontSize: fontSize.emphasis, fontFamily: fonts.heavy },
  outlinedLabel: { color: colors.accent },
  compactLabel: { flexShrink: 1, fontSize: fontSize.body, lineHeight: 17, textAlign: 'center' },
});
