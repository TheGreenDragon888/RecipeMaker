import type { IngredientUsage } from '../../../src/domain/recipe';
import { countPantryCoverage, mostReadyFirst, type PantryCoverage } from '../../../src/domain/pantryRanking';

/** One recipe's ingredient uses, from [ingredient, optional?] pairs. */
function uses(recipeId: number, ...rows: [string, boolean?][]): IngredientUsage[] {
  return rows.map(([ingredient, isOptional = false]) => ({ recipeId, ingredient, isOptional }));
}

/** Coverage for a recipe with `haveCount` of its `neededCount` ingredients on hand. */
const covered = (haveCount: number, neededCount: number): PantryCoverage => ({
  haveCount,
  neededCount,
  missingCount: neededCount - haveCount,
});
const label = ({ haveCount, neededCount }: PantryCoverage) => `${haveCount}/${neededCount}`;
const sorted = (...coverages: PantryCoverage[]) => [...coverages].sort(mostReadyFirst).map(label);

describe('countPantryCoverage', () => {
  it('counts the required ingredients and how many of them are on hand', () => {
    const coverage = countPantryCoverage(uses(1, ['egg'], ['cheese'], ['ham']), ['egg', 'cheese']);
    expect(coverage.get(1)).toEqual({ neededCount: 3, haveCount: 2, missingCount: 1 });
  });

  it('leaves out optional lines and staples', () => {
    const coverage = countPantryCoverage(uses(1, ['noodle'], ['cilantro', true], ['salt'], ['olive oil']), ['noodle']);
    expect(coverage.get(1)).toEqual({ neededCount: 1, haveCount: 1, missingCount: 0 });
  });

  it('counts an ingredient listed on several lines once', () => {
    const coverage = countPantryCoverage(uses(1, ['butter'], ['butter'], ['flour']), ['butter']);
    expect(coverage.get(1)).toEqual({ neededCount: 2, haveCount: 1, missingCount: 1 });
  });

  it('compares ingredient names regardless of capitals', () => {
    const coverage = countPantryCoverage(uses(1, ['Parmesan cheese']), ['parmesan CHEESE']);
    expect(coverage.get(1)?.haveCount).toBe(1);
  });

  it('keeps each recipe’s counts apart', () => {
    const coverage = countPantryCoverage([...uses(1, ['egg']), ...uses(2, ['egg'], ['milk'])], ['egg']);
    expect([coverage.get(1), coverage.get(2)].map((c) => c && label(c))).toEqual(['1/1', '1/2']);
  });
});

describe('mostReadyFirst', () => {
  it('puts the larger share on hand first, even with fewer ingredients on hand', () => {
    expect(sorted(covered(6, 7), covered(1, 1))).toEqual(['1/1', '6/7']);
  });

  it('puts the one with fewer to buy first when the shares are equal', () => {
    expect(sorted(covered(8, 10), covered(4, 5))).toEqual(['4/5', '8/10']);
  });

  it('puts the one using more of the pantry first when both are fully on hand', () => {
    expect(sorted(covered(2, 2), covered(6, 6))).toEqual(['6/6', '2/2']);
  });

  it('ranks a recipe with nothing to count with the fully covered ones', () => {
    expect(sorted(covered(6, 7), covered(0, 0), covered(2, 2))).toEqual(['2/2', '0/0', '6/7']);
  });

  it('calls two recipes with the same counts a tie, so the caller decides', () => {
    expect(mostReadyFirst(covered(1, 2), covered(1, 2))).toBe(0);
  });
});
