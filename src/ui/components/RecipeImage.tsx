// PRESENTATION LAYER: a recipe photo, filling the view it sits in (a card's tile, Recipe detail's banner). The
// photo's ThumbHash shows at once as a blurred stand-in, and the photo fades in over it once loaded (at once with
// Reduce Motion on). expo-image keeps downloaded photos on the phone, so each loads only once. If a photo can't
// load (offline, or the image host is down), this takes itself away, with anything drawn over it, so the tinted
// tile or banner under it shows again.
import React, { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useReduceMotion } from '../motion/useReduceMotion';

type Props = {
  /** The photo's address (a RecipePhoto's thumbUrl or bannerUrl). */
  uri: string;
  /** Its ThumbHash, drawn while the photo loads. */
  thumbhash: string;
  /** Drawn over the photo, and only while it shows (the banner's photo credit). */
  children?: ReactNode;
};

/** How long the photo takes to fade in over its blurred stand-in, in milliseconds. */
const FADE_IN_MS = 200;

export function RecipeImage({ uri, thumbhash, children }: Props) {
  const reduceMotion = useReduceMotion();
  // Kept with the address that failed, so a different photo is tried afresh.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  if (failedUri === uri) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Image
        testID="recipe-photo"
        source={{ uri }}
        placeholder={{ thumbhash }}
        // The card and banner crop the photo, so its stand-in is cropped the same way and the two line up.
        contentFit="cover"
        placeholderContentFit="cover"
        cachePolicy="disk"
        transition={reduceMotion ? 0 : FADE_IN_MS}
        // Screen readers skip it: the recipe's name is beside it.
        accessible={false}
        onError={() => setFailedUri(uri)}
        style={StyleSheet.absoluteFill}
      />
      {children}
    </View>
  );
}
