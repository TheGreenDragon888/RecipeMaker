import { scaleStepParts, splitStepAmounts, type StepPart } from '../../../src/domain/stepAmounts';

/** The amounts found in a step, without the text around them. */
const amountsIn = (step: string) => splitStepAmounts(step).filter((part) => part.kind === 'amount');

describe('splitStepAmounts', () => {
  it('splits a step into the text around an amount and the amount', () => {
    expect(splitStepAmounts('Add about 1/4 cup of water.')).toEqual<StepPart[]>([
      { kind: 'text', text: 'Add about ' },
      { kind: 'amount', min: 0.25, max: null, unit: 'cup' },
      { kind: 'text', text: ' of water.' },
    ]);
  });

  it.each([
    ['Add 3 cups water.', 3],
    ['Add 1 1/2 cups water.', 1.5],
    ['Add 1.5 cups water.', 1.5],
    ['Add ⅓ cup milk.', 1 / 3],
    ['Add 1½ cups water.', 1.5],
  ])('reads the number in "%s"', (step, amount) => {
    expect(amountsIn(step)).toEqual([expect.objectContaining({ min: amount, max: null })]);
  });

  it.each(['Add 2-3 Tbsp lime juice.', 'Add 2–3 Tbsp lime juice.', 'Add 2 to 3 Tbsp lime juice.'])(
    'reads the range in "%s"',
    (step) => {
      expect(amountsIn(step)).toEqual([{ kind: 'amount', min: 2, max: 3, unit: 'Tbsp' }]);
    },
  );

  it('reads an amount written without a space before its unit', () => {
    expect(amountsIn('Use a mug (8oz. or larger).')).toEqual([{ kind: 'amount', min: 8, max: null, unit: 'oz' }]);
  });

  it('finds every amount in a step', () => {
    expect(amountsIn('Whisk 2 Tbsp soy sauce with 1 tsp sugar.').map((part) => part.kind === 'amount' && part.unit)).toEqual([
      'Tbsp',
      'tsp',
    ]);
  });

  it.each(['Bake for 20 minutes.', 'Heat the oven to 350°F.', 'Grease a 9x13 pan.', 'Cut into 1-inch pieces.', 'Serve 4 people.'])(
    'leaves "%s" as text, since its number is not an amount',
    (step) => {
      expect(splitStepAmounts(step)).toEqual([{ kind: 'text', text: step }]);
    },
  );

  it.each(['Use a 2-tablespoon scoop.', 'Spread into a 2-quart baking dish.'])(
    'leaves the hyphenated size in "%s", since it names a size, not an amount',
    (step) => {
      expect(amountsIn(step)).toEqual([]);
    },
  );

  it.each([
    'Put 1/2 cup cooked rice in each container.',
    'Add ⅓ cup oats each to four containers.',
    'Add 3 tablespoons of peanut butter to each container.',
    'Use 2 Tbsp per falafel.',
  ])('leaves the amount for one portion in "%s"', (step) => {
    expect(amountsIn(step)).toEqual([]);
  });

  it('leaves every amount in a sentence that ends by sharing them out "to each"', () => {
    const step = 'Add 1/2 cup black beans, 1/3 cup salsa, and 1 oz. shredded cheese to each bowl.';
    expect(amountsIn(step)).toEqual([]);
  });

  it('still reads the amounts in the step\'s other sentences', () => {
    const step = 'Simmer the rice in 3 cups water. Put 1/2 cup rice in each bowl.';
    expect(amountsIn(step)).toEqual([{ kind: 'amount', min: 3, max: null, unit: 'cups' }]);
  });

  it('reads an amount when "per" comes later in its sentence, as in "per side"', () => {
    expect(amountsIn('Cook in 1 Tbsp oil about 5 minutes per side.')).toEqual([
      { kind: 'amount', min: 1, max: null, unit: 'Tbsp' },
    ]);
  });

  it('still reads an amount of each of several ingredients', () => {
    expect(amountsIn('Add 1/4 tsp each salt and pepper.')).toEqual([{ kind: 'amount', min: 0.25, max: null, unit: 'tsp' }]);
  });
});

describe('scaleStepParts', () => {
  it('multiplies each amount and leaves the text', () => {
    const parts: StepPart[] = [
      { kind: 'text', text: 'Add ' },
      { kind: 'amount', min: 2, max: 3, unit: 'Tbsp' },
    ];
    expect(scaleStepParts(parts, 2)).toEqual([
      { kind: 'text', text: 'Add ' },
      { kind: 'amount', min: 4, max: 6, unit: 'Tbsp' },
    ]);
  });

  it('throws RangeError for a factor of 0', () => {
    expect(() => scaleStepParts([], 0)).toThrow(RangeError);
  });
});
