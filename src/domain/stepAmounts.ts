// BUSINESS LAYER: the amounts written in a recipe step ("add 3 cups water"), so Recipe detail's scale buttons can
// scale them. Steps are free text, so this is a rule of thumb, checked against recipes.db's steps
// (tests/integration/stepAmounts.test.ts):
// - An amount is a number directly followed by a kitchen unit. Times, temperatures, pan sizes and inches have no
//   such unit, so they are never amounts.
// - A hyphenated amount names a size ("a 2-quart baking dish", "a 2-tablespoon scoop"), so it isn't one.
// - An amount for one portion stays as written, since scaling the recipe changes how many portions there are, not
//   how big each is: "per" right after it ("2 Tbsp per falafel"), or "in each" / "to each" anywhere in its sentence
//   ("Add 1/2 cup beans and 1/3 cup salsa to each bowl.").
// Known misses: amounts in words ("one cup") aren't found, and a size without a hyphen ("a 2 quart dish") is scaled.
import { assertValidFactor } from './scaleIngredients';

export type StepPart =
  | { kind: 'text'; text: string }
  /** `unit` is as the step wrote it ("Tbsp", "cups"); `max` is null unless the step gave a range. */
  | { kind: 'amount'; min: number; max: number | null; unit: string };

const UNICODE_FRACTIONS: Record<string, number> = {
  '½': 1 / 2,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
};
const FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join('');

/** "1 1/2", "1/2", "1½", "1.5", ".5" or "½". */
const NUMBER = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d+[${FRACTION_CHARS}]|\d+(?:\.\d+)?|\.\d+|[${FRACTION_CHARS}])`;
const UNIT = String.raw`(?:cups?|tablespoons?|tbsps?|tbs|teaspoons?|tsps?|ounces?|oz|pounds?|lbs?|cloves?|cans?|sticks?|quarts?|pints?)`;
/** A number, an optional range ("2-3", "2–3", "2 to 3"), then a unit, with spaces or a hyphen between. */
const AMOUNT = new RegExp(String.raw`(${NUMBER})(?:\s*(?:-|–|to)\s*(${NUMBER}))?(\s*|-)(${UNIT})\b`, 'gi');
/** Words right after an amount that make it one portion's: "… rice in each", "… oats each to four", "… per falafel". */
const ONE_PORTION = /^\s*(?:of\s+)?(?:[\w'-]+\s+){0,3}?(?:in each|to each|into each|each to|each into|per)\b/i;
/**
 * Words anywhere in a sentence that share its amounts out: "Add 1/2 cup beans, 1/3 cup salsa … to each bowl."
 * "per" isn't one, since "5 minutes per side" says nothing about the oil in the same sentence.
 */
const SHARED_OUT = /\b(?:in each|to each|into each|each to|each into)\b/i;
/** Where a new sentence starts: after ". ", "! " or "? " and before a capital ("1 oz. shredded" isn't one). */
const SENTENCE_BREAK = /[.!?]\s+(?=[A-Z(])/g;

/** The sentence of `step` that holds the character at `index`. */
function sentenceAt(step: string, index: number): string {
  let start = 0;
  for (const brk of step.matchAll(SENTENCE_BREAK)) {
    const next = brk.index + brk[0].length;
    if (next > index) return step.slice(start, brk.index + 1);
    start = next;
  }
  return step.slice(start);
}
/** A character that, just before a number, makes it part of something else ("9x13", "1/2", "v2"). */
const JOINED_BEFORE = /[\w/.]/;

function readNumber(text: string): number {
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(text);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = /^(\d+)\/(\d+)$/.exec(text);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const last = text[text.length - 1];
  if (last in UNICODE_FRACTIONS) return Number(text.slice(0, -1) || 0) + UNICODE_FRACTIONS[last];
  return Number(text);
}

/** The step as text and amounts, in order. A step with no amounts is one text part. */
export function splitStepAmounts(step: string): StepPart[] {
  const parts: StepPart[] = [];
  let textStart = 0;
  for (const match of step.matchAll(AMOUNT)) {
    const [whole, min, max, gap, unit] = match;
    const start = match.index;
    const end = start + whole.length;
    const isSize = gap === '-';
    const isPartOfSomethingElse = JOINED_BEFORE.test(step[start - 1] ?? '');
    const isOnePortion = ONE_PORTION.test(step.slice(end)) || SHARED_OUT.test(sentenceAt(step, start));
    if (isSize || isPartOfSomethingElse || isOnePortion) continue;
    if (start > textStart) parts.push({ kind: 'text', text: step.slice(textStart, start) });
    parts.push({ kind: 'amount', min: readNumber(min), max: max === undefined ? null : readNumber(max), unit });
    textStart = end;
  }
  if (textStart < step.length) parts.push({ kind: 'text', text: step.slice(textStart) });
  return parts;
}

/** Each amount times `factor`; the text stays as written. */
export function scaleStepParts(parts: StepPart[], factor: number): StepPart[] {
  assertValidFactor(factor);
  return parts.map((part) =>
    part.kind === 'text' ? part : { ...part, min: part.min * factor, max: part.max === null ? null : part.max * factor },
  );
}
