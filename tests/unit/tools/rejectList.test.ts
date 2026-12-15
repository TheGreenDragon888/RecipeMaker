// TOOLING: the hand-made list of recipes whose photo is wrong (tools/recipe-images/rejectList.ts).
import { parseRejectList } from '../../../tools/recipe-images/rejectList';

describe('parseRejectList', () => {
  it('reads one recipe id per line', () => {
    expect(parseRejectList('12\n345\n')).toEqual(new Set([12, 345]));
  });

  it('ignores a note after # on the same line', () => {
    expect(parseRejectList('12  # a photo of plates, not the dish')).toEqual(new Set([12]));
  });

  it('ignores blank lines and lines that are only a note', () => {
    expect(parseRejectList('# wrong photos\n\n  \n7\n')).toEqual(new Set([7]));
  });

  it('accepts Windows line endings', () => {
    expect(parseRejectList('1\r\n2\r\n')).toEqual(new Set([1, 2]));
  });

  it('throws on a line that is not a recipe id, so a typo cannot quietly keep a wrong photo', () => {
    expect(() => parseRejectList('12\n1o4\n')).toThrow('line 2');
  });

  it('is empty for an empty file', () => {
    expect(parseRejectList('')).toEqual(new Set());
  });
});
