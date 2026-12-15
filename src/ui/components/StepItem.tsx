// PRESENTATION LAYER: one numbered step of a recipe, with the mockup's amber number circle. Amounts the scale
// buttons changed are in bold, so the cook can see which numbers the app rewrote.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StepSegment } from '../format/stepText';
import { colors, fonts, fontSize, radii, spacing } from '../theme';

type Props = {
  number: number;
  /** The step's text in pieces (see scaledStepSegments); one unscaled piece when shown as written. */
  segments: StepSegment[];
};

export function StepItem({ number, segments }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.badge}>
        <Text style={styles.number}>{String(number)}</Text>
      </View>
      <Text style={styles.text}>
        {segments.map((segment, index) =>
          segment.scaled ? (
            <Text key={index} style={styles.scaled}>
              {segment.text}
            </Text>
          ) : (
            segment.text
          ),
        )}
      </Text>
    </View>
  );
}

const BADGE_SIZE = 24;

const styles = StyleSheet.create({
  // No bottom margin: the list of steps spaces them, so the last one has no gap under it (as in the mockup).
  row: { flexDirection: 'row', gap: spacing.md },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.amberSoft,
  },
  number: { fontSize: fontSize.caption, fontFamily: fonts.heavy, color: colors.amber },
  text: { flex: 1, fontFamily: fonts.regular, fontSize: fontSize.body, lineHeight: 21, color: colors.text },
  scaled: { fontFamily: fonts.bold },
});
