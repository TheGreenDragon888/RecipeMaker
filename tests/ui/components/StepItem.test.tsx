import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { StepItem } from '../../../src/ui/components/StepItem';
import { fonts } from '../../../src/ui/theme';
import { shownText, styleOf } from '../../support/screen';

const asWritten = [{ text: 'Brown the beef.', scaled: false }];
const scaled = [
  { text: 'Add ', scaled: false },
  { text: '2 cups', scaled: true },
  { text: ' water.', scaled: false },
];

describe('StepItem', () => {
  it('shows the step number', async () => {
    await render(<StepItem number={2} segments={asWritten} />);
    expect(shownText()).toContain('2');
  });

  it('shows the step text', async () => {
    await render(<StepItem number={2} segments={asWritten} />);
    expect(shownText()).toContain('Brown the beef.');
  });

  it('reads a step with a scaled amount as one sentence', async () => {
    await render(<StepItem number={1} segments={scaled} />);
    expect(screen.getByText('Add 2 cups water.')).toBeTruthy();
  });

  it('shows a scaled amount in bold', async () => {
    await render(<StepItem number={1} segments={scaled} />);
    expect(styleOf(screen.getByText('2 cups')).fontFamily).toBe(fonts.bold);
  });
});
