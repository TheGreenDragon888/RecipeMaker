import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PrimaryButton } from '../../../src/ui/components/PrimaryButton';
import { fadedViews, fadesAsOnePicture, pressIn, shownIcons, shownText, scaleWhilePressed, styleOf } from '../../support/screen';
import { colors, fontSize, spacing } from '../../../src/ui/theme';
import { pressedScale } from '../../../src/ui/motion/pressFeedback';

describe('PrimaryButton', () => {
  it('shows its label', async () => {
    await render(<PrimaryButton label="Return to Pantry" onPress={() => {}} />);
    expect(shownText()).toContain('Return to Pantry');
  });

  it('calls onPress when pressed', async () => {
    const onPress = jest.fn();
    await render(<PrimaryButton label="Go" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is marked disabled when disabled', async () => {
    await render(<PrimaryButton label="Go" onPress={() => {}} disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('fades as one picture when disabled', async () => {
    await render(<PrimaryButton label="Find recipes" onPress={() => {}} disabled showArrow />);
    expect(fadedViews().map(fadesAsOnePicture)).toEqual([true]);
  });

  it('fades as one picture while pressed', async () => {
    await render(<PrimaryButton label="Find recipes" onPress={() => {}} showArrow />);
    await pressIn(screen.getByRole('button'));
    expect(fadedViews().map(fadesAsOnePicture)).toEqual([true]);
  });

  it('is announced by its label alone, without the arrow', async () => {
    await render(<PrimaryButton label="Find recipes" onPress={() => {}} showArrow />);
    expect(screen.getByRole('button')).toHaveAccessibleName('Find recipes');
  });

  it('draws an arrow icon after the label when showArrow is set', async () => {
    await render(<PrimaryButton label="Find recipes" onPress={() => {}} showArrow />);
    expect(shownIcons()).toEqual(['arrowRight']);
  });

  it('draws no icon without showArrow', async () => {
    await render(<PrimaryButton label="Return to Pantry" onPress={() => {}} />);
    expect(shownIcons()).toEqual([]);
  });
});

describe('PrimaryButton press feedback', () => {
  it('shrinks the button while a finger is on it', async () => {
    await render(<PrimaryButton label="Find recipes" onPress={() => {}} />);
    expect(await scaleWhilePressed(screen.getByRole('button'))).toBeCloseTo(pressedScale('button', false), 3);
  });
});

describe('PrimaryButton looks', () => {
  const button = () => screen.getByRole('button');
  const label = (text: string) => styleOf(screen.getByText(text));

  it('is filled with the accent by default', async () => {
    await render(<PrimaryButton label="Use Ingredients" onPress={() => {}} />);
    expect([styleOf(button()).backgroundColor, label('Use Ingredients').color]).toEqual([colors.accent, colors.onAccent]);
  });

  it('can be outlined, as the board draws "Return to Pantry" beside "Use Ingredients"', async () => {
    await render(<PrimaryButton label="Return to Pantry" variant="outlined" onPress={() => {}} />);
    const { backgroundColor, borderColor, borderWidth } = styleOf(button());
    expect([backgroundColor, borderColor, borderWidth, label('Return to Pantry').color]).toEqual([
      colors.surface,
      colors.border,
      1.5,
      colors.accent,
    ]);
  });

  it('can be compact, with the footer\'s 14 px label centered so it can wrap', async () => {
    await render(<PrimaryButton label="Use Ingredients" compact onPress={() => {}} />);
    const { fontSize: size, textAlign } = label('Use Ingredients');
    expect([size, textAlign, styleOf(button()).paddingHorizontal]).toEqual([fontSize.body, 'center', spacing.sm]);
  });

  it('can tell a screen reader what it does', async () => {
    await render(<PrimaryButton label="Use Ingredients" hint="Takes the amounts out of your pantry" onPress={() => {}} />);
    expect(button().props.accessibilityHint).toBe('Takes the amounts out of your pantry');
  });
});
