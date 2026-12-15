import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { TitleRow } from '../../../src/ui/components/TitleRow';
import { colors, fonts } from '../../../src/ui/theme';
import { shownText, styleOf } from '../../support/screen';

const LINE = "what's cookin' good lookin'?";

describe('TitleRow', () => {
  it('shows the title, then the handwritten line beside it', async () => {
    await render(<TitleRow title="All Recipes" splash={LINE} />);
    expect(shownText()).toEqual(['All Recipes', LINE]);
  });

  it('writes the line in the handwritten font, in the accent color', async () => {
    await render(<TitleRow title="All Recipes" splash={LINE} />);
    const { fontFamily, color } = styleOf(screen.getByText(LINE));
    expect([fontFamily, color]).toEqual([fonts.handwritten, colors.accent]);
  });

  it('keeps a long line on one line by shrinking it, to 3/4 size at most', async () => {
    await render(<TitleRow title="All Recipes" splash={LINE} />);
    const { numberOfLines, adjustsFontSizeToFit, minimumFontScale } = screen.getByText(LINE).props;
    expect([numberOfLines, adjustsFontSizeToFit, minimumFontScale]).toEqual([1, true, 0.75]);
  });

  it("leaves room on the line's right so Android doesn't slice its slanted letters", async () => {
    await render(<TitleRow title="All Recipes" splash={LINE} />);
    expect(styleOf(screen.getByText(LINE)).paddingRight).toBeGreaterThan(0);
  });
});
