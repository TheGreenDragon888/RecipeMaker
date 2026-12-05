import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScaleButtons } from '../../../src/ui/components/ScaleButtons';
import { colors } from '../../../src/ui/theme';
import { fadesAsOnePicture, scaleWhilePressed, shownText, styleOf } from '../../support/screen';

const button = (name: string) => screen.getByRole('button', { name });

describe('ScaleButtons', () => {
  it('shows the five scales in order, as on the board', async () => {
    await render(<ScaleButtons scale={1} onChange={() => {}} />);
    expect(shownText()).toEqual(['1/4×', '1/2×', '1×', '2×', '4×']);
  });

  it('names each button for a screen reader', async () => {
    await render(<ScaleButtons scale={1} onChange={() => {}} />);
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityLabel)).toEqual([
      'Quarter amounts',
      'Half amounts',
      'Amounts as written',
      'Double amounts',
      'Quadruple amounts',
    ]);
  });

  it('reports only the current scale as selected', async () => {
    await render(<ScaleButtons scale={2} onChange={() => {}} />);
    expect(screen.getAllByRole('button').map((b) => b.props.accessibilityState.selected)).toEqual([
      false,
      false,
      false,
      true,
      false,
    ]);
  });

  it('fills the current scale with the accent', async () => {
    await render(<ScaleButtons scale={2} onChange={() => {}} />);
    const { backgroundColor, borderColor } = styleOf(button('Double amounts'));
    expect([backgroundColor, borderColor]).toEqual([colors.accent, colors.accent]);
  });

  it('writes the current scale in the color drawn on the accent', async () => {
    await render(<ScaleButtons scale={2} onChange={() => {}} />);
    expect(styleOf(screen.getByText('2×')).color).toBe(colors.onAccent);
  });

  it('draws the other scales plain', async () => {
    await render(<ScaleButtons scale={2} onChange={() => {}} />);
    const { backgroundColor, borderColor } = styleOf(button('Half amounts'));
    expect([backgroundColor, borderColor, styleOf(screen.getByText('1/2×')).color]).toEqual([
      colors.surface,
      colors.border,
      colors.textSecondary,
    ]);
  });

  it('calls onChange with the scale tapped', async () => {
    const onChange = jest.fn();
    await render(<ScaleButtons scale={1} onChange={onChange} />);
    await fireEvent.press(button('Double amounts'));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('gives each button a touch area at least 44 px tall, though it is drawn 30 px tall', async () => {
    await render(<ScaleButtons scale={1} onChange={() => {}} />);
    const b = button('Half amounts');
    expect(styleOf(b).height + b.props.hitSlop.top + b.props.hitSlop.bottom).toBeGreaterThanOrEqual(44);
  });

  it('fades each button as one picture', async () => {
    await render(<ScaleButtons scale={1} onChange={() => {}} />);
    expect(fadesAsOnePicture(button('Half amounts'))).toBe(true);
  });

  it('shrinks a button while it is pressed', async () => {
    await render(<ScaleButtons scale={1} onChange={() => {}} />);
    expect(await scaleWhilePressed(button('Half amounts'))).toBeLessThan(1);
  });
});
