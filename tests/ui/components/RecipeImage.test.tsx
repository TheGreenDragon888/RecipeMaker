// PRESENTATION LAYER: a recipe photo (src/ui/components/RecipeImage.tsx). expo-image draws a native view in Jest, so
// these tests read the props that view received (shownPhotos in tests/support/screen.ts) rather than a picture.
import React from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { RecipeImage } from '../../../src/ui/components/RecipeImage';
import { shownPhotos, shownText, styleOf } from '../../support/screen';

const THUMB = 'https://images.example.com/recipes/1-thumb-561b06c431.webp';
const BLUR = 'lDkGJYRuuqkDVXhzbWR5ek9DwkMF';

const photo = () => shownPhotos()[0];
const failToLoad = async () => fireEvent(photo().element, 'error', { nativeEvent: { error: 'offline' } });

describe('RecipeImage', () => {
  it('shows the photo from its address', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().uri).toBe(THUMB);
  });

  it('shows the blurred stand-in from its ThumbHash while the photo loads', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().placeholder).toBe(`thumbhash:/${BLUR}`);
  });

  it('keeps the slashes a ThumbHash can hold (expo-image carries each as an escaped backslash, %5C)', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash="1lkGDwZ/epuodXqHd3eHh2aM6TAKDsMD" />);
    expect(photo().placeholder).toBe('thumbhash:/1lkGDwZ%5CepuodXqHd3eHh2aM6TAKDsMD');
  });

  it('crops the photo to fill its space', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().element.props.contentFit).toBe('cover');
  });

  it('crops the blurred stand-in the same way, so it lines up with the photo', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().element.props.placeholderContentFit).toBe('cover');
  });

  it('keeps a downloaded photo on the phone, so it loads once', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().element.props.cachePolicy).toBe('disk');
  });

  it('fills the space of the view it is in', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(styleOf(photo().element)).toMatchObject({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
  });

  it('is skipped by screen readers (the text beside it names the recipe)', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().element.props.accessible).toBe(false);
  });

  it('fades the photo in over its blurred stand-in', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().element.props.transition).toEqual({ duration: 200 });
  });

  it('shows the photo at once with Reduce Motion on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    expect(photo().element.props.transition).toEqual({ duration: 0 });
  });

  it('takes itself away when the photo cannot load (offline, say), so what is under it shows again', async () => {
    await render(
      <View>
        <Text>Tint</Text>
        <RecipeImage uri={THUMB} thumbhash={BLUR} />
      </View>,
    );
    await failToLoad();
    expect([shownPhotos(), shownText()]).toEqual([[], ['Tint']]);
  });

  it('tries again for a different photo after one failed', async () => {
    await render(<RecipeImage uri={THUMB} thumbhash={BLUR} />);
    await failToLoad();
    const other = 'https://images.example.com/recipes/2-thumb-0123456789.webp';
    await act(() => screen.rerender(<RecipeImage uri={other} thumbhash={BLUR} />));
    expect(photo().uri).toBe(other);
  });

  it('draws what it is given over the photo (the banner\'s photo credit)', async () => {
    await render(
      <RecipeImage uri={THUMB} thumbhash={BLUR}>
        <Text>Photo: Budget Bytes</Text>
      </RecipeImage>,
    );
    expect(shownText()).toEqual(['Photo: Budget Bytes']);
  });

  it('takes what it draws over the photo away with it when the photo cannot load', async () => {
    await render(
      <RecipeImage uri={THUMB} thumbhash={BLUR}>
        <Text>Photo: Budget Bytes</Text>
      </RecipeImage>,
    );
    await failToLoad();
    expect(shownText()).toEqual([]);
  });
});

afterEach(() => jest.restoreAllMocks());
