import { formatScaleLabel, formatScaleSpoken } from '../../../src/ui/format/recipeScale';

describe('formatScaleLabel', () => {
  it.each([
    [0.25, '1/4×'],
    [0.5, '1/2×'],
    [1, '1×'],
    [2, '2×'],
    [4, '4×'],
  ])('labels %p as "%s", as on the board', (scale, label) => {
    expect(formatScaleLabel(scale)).toBe(label);
  });
});

describe('formatScaleSpoken', () => {
  it.each([
    [0.25, 'Quarter amounts'],
    [0.5, 'Half amounts'],
    [1, 'Amounts as written'],
    [2, 'Double amounts'],
    [4, 'Quadruple amounts'],
  ])('reads %p to a screen reader as "%s"', (scale, spoken) => {
    expect(formatScaleSpoken(scale)).toBe(spoken);
  });
});
