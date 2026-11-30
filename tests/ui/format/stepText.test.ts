import { scaledStepSegments } from '../../../src/ui/format/stepText';

/** The step as one string, the way it reads on screen. */
const shown = (step: string, scale: number) =>
  scaledStepSegments(step, scale)
    .map((segment) => segment.text)
    .join('');

describe('scaledStepSegments', () => {
  it('shows the step exactly as written at 1×', () => {
    expect(scaledStepSegments('Add 1.5 cups water.', 1)).toEqual([{ text: 'Add 1.5 cups water.', scaled: false }]);
  });

  it('marks each scaled amount, apart from the text around it', () => {
    expect(scaledStepSegments('Add 1 cup water.', 2)).toEqual([
      { text: 'Add ', scaled: false },
      { text: '2 cups', scaled: true },
      { text: ' water.', scaled: false },
    ]);
  });

  it('writes the scaled amount as a kitchen fraction', () => {
    expect(shown('Add 1 1/2 cups water.', 0.5)).toBe('Add 3/4 cup water.');
  });

  it('writes a scaled range with a dash', () => {
    expect(shown('Add 2-3 Tbsp lime juice.', 0.5)).toBe('Add 1–1 1/2 Tbsp lime juice.');
  });

  it('keeps an abbreviated unit as the step wrote it', () => {
    expect(shown('Add 1 Tbsp oil.', 4)).toBe('Add 4 Tbsp oil.');
  });

  it('makes a unit singular when the amount drops to 1 or less', () => {
    expect(shown('Add 2 Cups broth.', 0.5)).toBe('Add 1 Cup broth.');
  });

  it('does not say "about" twice when the step already does', () => {
    expect(shown('Add about 1/3 cup water.', 0.25)).toBe('Add about 1/8 cup water.');
  });

  it('leaves a step without amounts as one unscaled segment', () => {
    expect(scaledStepSegments('Bake for 20 minutes.', 2)).toEqual([{ text: 'Bake for 20 minutes.', scaled: false }]);
  });
});
