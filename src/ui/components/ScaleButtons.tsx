// PRESENTATION LAYER: Recipe detail's row of scale buttons (1/4×, 1/2×, 1×, 2×, 4×) beside the Ingredients heading,
// as on the board: small rounded buttons, the current one filled with the accent.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RECIPE_SCALES } from '../../domain/scaleIngredients';
import { formatScaleLabel, formatScaleSpoken } from '../format/recipeScale';
import { colors, fonts, radii, spacing } from '../theme';
import { PressableScale } from './PressableScale';

type Props = {
  /** The scale in use: 1 is the recipe as written. */
  scale: number;
  onChange: (scale: number) => void;
};

/** The board draws the buttons 30 px tall; this much more above and below makes the touch area 44 px. */
const HEIGHT = 30;
const TOUCH_SLOP = { top: 7, bottom: 7, left: 0, right: 0 };

export function ScaleButtons({ scale, onChange }: Props) {
  return (
    <View style={styles.row}>
      {RECIPE_SCALES.map((option) => {
        const selected = option === scale;
        return (
          <PressableScale
            key={option}
            size="small"
            accessibilityRole="button"
            accessibilityLabel={formatScaleSpoken(option)}
            accessibilityState={{ selected }}
            hitSlop={TOUCH_SLOP}
            onPress={() => onChange(option)}
            // Android fades the button as one picture, not its fill and label separately (see AGENTS.md §5.2).
            needsOffscreenAlphaCompositing
            style={({ pressed }) => [styles.button, selected && styles.selected, pressed && styles.pressed]}
          >
            <Text style={[styles.label, selected && styles.selectedLabel]} numberOfLines={1}>
              {formatScaleLabel(option)}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs },
  button: {
    minWidth: 38,
    height: HEIGHT,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.accent, backgroundColor: colors.accent },
  pressed: { opacity: 0.8 },
  // The board's 12.5 px.
  label: { fontFamily: fonts.bold, fontSize: 12.5, color: colors.textSecondary },
  selectedLabel: { fontFamily: fonts.heavy, color: colors.onAccent },
});
