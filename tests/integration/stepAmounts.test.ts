// The step-amount rule run over every step in the bundled recipes.db: scaling must never touch a time, a
// temperature, a pan size or an inch size, and known steps must come out as expected.
import { SqliteRecipeRepository } from '../../src/data/SqliteRecipeRepository';
import type { Recipe } from '../../src/domain/recipe';
import { splitStepAmounts } from '../../src/domain/stepAmounts';
import { openRecipesDbForTest } from '../support/nodeSqliteDatabase';

const repo = new SqliteRecipeRepository(openRecipesDbForTest());

/** Numbers in steps that are not amounts: "20 minutes", "350°F", "9x13", "1-inch". */
const NOT_AMOUNTS = [
  /\b\d+(?:\s*(?:-|–|to)\s*\d+)?\s*(?:minutes?|mins?|hours?|hrs?|seconds?)\b/gi,
  /\b\d{3}\s*°?\s*(?:F|C|degrees)\b/gi,
  /\b\d+\s*[x×]\s*\d+\b/gi,
  /\b\d+(?:\.\d+)?\s*(?:-?inch|in\.)/gi,
];

const notAmountsIn = (text: string) => NOT_AMOUNTS.flatMap((pattern) => text.match(pattern) ?? []).sort();

let recipes: Recipe[];

beforeAll(async () => {
  const summaries = await repo.listRecipeSummaries();
  recipes = (await Promise.all(summaries.map(({ id }) => repo.getRecipe(id)))).filter((r): r is Recipe => r !== null);
});

const stepsOf = (id: number) => recipes.find((recipe) => recipe.id === id)!.steps;
const amountsIn = (step: string) => splitStepAmounts(step).filter((part) => part.kind === 'amount');

describe('step amounts in recipes.db', () => {
  it('never takes a time, temperature, pan size or inch size for an amount', () => {
    const changed = recipes.flatMap((recipe) =>
      recipe.steps.flatMap((step) => {
        // Join the text parts with a gap where each amount was: whatever the rule took is missing from them.
        const left = splitStepAmounts(step)
          .map((part) => (part.kind === 'text' ? part.text : '\u0000'))
          .join('');
        const before = notAmountsIn(step);
        return before.join('|') === notAmountsIn(left).join('|') ? [] : [`${recipe.id}: ${step}`];
      }),
    );
    expect(changed).toEqual([]);
  });

  it('reads "3 cups water" in Poor Man\'s Burrito Bowls (recipe 9)', () => {
    expect(amountsIn(stepsOf(9)[0])).toContainEqual({ kind: 'amount', min: 3, max: null, unit: 'cups' });
  });

  it('leaves the amounts shared out "to each bowl" in recipe 9', () => {
    const step = stepsOf(9).find((text) => text.includes('to each bowl'))!;
    expect(amountsIn(step)).toEqual([]);
  });

  it('leaves the 2-tablespoon scoop in Greek Black Bean Sliders (recipe 92)', () => {
    const step = stepsOf(92).find((text) => text.includes('2-tablespoon scoop'))!;
    expect(amountsIn(step)).toEqual([]);
  });

  it('reads "1/4 tsp each salt and pepper" in 1-Pot Red Lentil Chili (recipe 150)', () => {
    const step = stepsOf(150).find((text) => text.includes('each salt and pepper'))!;
    expect(amountsIn(step)).toContainEqual({ kind: 'amount', min: 0.25, max: null, unit: 'tsp' });
  });
});
