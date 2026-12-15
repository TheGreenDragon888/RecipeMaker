import { pickSplashText, SPLASH_TEXTS } from '../../../src/ui/format/splashTexts';

describe('SPLASH_TEXTS', () => {
  it("holds the splash list's 10 lines, then the board's Bookmarks line", () => {
    expect(SPLASH_TEXTS).toEqual([
      "what'chu lookin' for?",
      "what's cookin' good lookin'?",
      "you 'boutta blow this up",
      'get yo oven pre-HEATED',
      'some lovely recipes you got',
      "as long as there's garlic",
      'I love onions',
      'ready for the smells?',
      "let's make something good",
      'I love you; text me back',
      "what'chu lookin' for, fool?",
    ]);
  });
});

describe('pickSplashText', () => {
  it('picks the first line for the lowest random number', () => {
    expect(pickSplashText(0)).toBe("what'chu lookin' for?");
  });

  it('picks the last line for a random number just under 1', () => {
    expect(pickSplashText(0.9999)).toBe("what'chu lookin' for, fool?");
  });

  it('gives every line an equal share of the random numbers', () => {
    const middles = SPLASH_TEXTS.map((_, i) => (i + 0.5) / SPLASH_TEXTS.length);
    expect(middles.map(pickSplashText)).toEqual(SPLASH_TEXTS);
  });

  it('still picks a line for a random number of exactly 1', () => {
    expect(pickSplashText(1)).toBe("what'chu lookin' for, fool?");
  });
});
