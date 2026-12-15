// PRESENTATION LAYER: a screen's title with its handwritten splash line beside it (Bookmarks and All Recipes). A long
// line shrinks to stay on one line beside the title; iOS stops at 3/4 size, and Android shrinks as far as it needs.
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, fontSize, spacing } from '../theme';

type Props = { title: string; splash: string };

export function TitleRow({ title, splash }: Props) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.splash} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {splash}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  title: { fontFamily: fonts.heading, fontSize: fontSize.screenTitle, color: colors.text },
  // Caveat's slanted letters stick out of their box, and Android clips them there (see AGENTS.md §5.2).
  splash: { flexShrink: 1, paddingRight: spacing.xs, fontFamily: fonts.handwritten, fontSize: 20, color: colors.accent },
});
