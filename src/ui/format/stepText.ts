// PRESENTATION LAYER: a recipe step with its amounts scaled ("Add 1 cup water" → "Add 2 cups water" at 2×). Which
// numbers are amounts is the domain's rule (src/domain/stepAmounts.ts); this writes them back as text.
import { scaleStepParts, splitStepAmounts, type StepPart } from '../../domain/stepAmounts';
import { formatQuantity } from './quantity';

/** A piece of a step; `scaled` marks an amount the app changed, which the screen shows in bold. */
export type StepSegment = { text: string; scaled: boolean };

/** Unit words with a plural "s"; abbreviations ("Tbsp", "oz", "lbs") stay as the step wrote them. */
const WORD_UNITS = new Set(['cup', 'tablespoon', 'teaspoon', 'ounce', 'pound', 'clove', 'can', 'stick', 'quart', 'pint']);

/** The step's own unit word, made singular or plural to suit the new amount ("Cups" → "Cup"). */
function unitFor(unit: string, isPlural: boolean): string {
  const singular = /s$/i.test(unit) && WORD_UNITS.has(unit.slice(0, -1).toLowerCase()) ? unit.slice(0, -1) : unit;
  if (!WORD_UNITS.has(singular.toLowerCase())) return unit;
  return isPlural ? `${singular}s` : singular;
}

function amountText(part: Extract<StepPart, { kind: 'amount' }>, textBefore: string): string {
  const isPlural = (part.max ?? part.min) > 1;
  let quantity = formatQuantity(part.min, part.max);
  // "Add about 1/3 cup" at 1/4× is "Add about 1/8 cup", not "Add about about 1/8 cup".
  if (/\babout\s*$/i.test(textBefore)) quantity = quantity.replace(/^about /, '');
  return `${quantity} ${unitFor(part.unit, isPlural)}`;
}

/** The step in pieces, with each amount times `scale`. At 1× it is the step exactly as written. */
export function scaledStepSegments(step: string, scale: number): StepSegment[] {
  if (scale === 1) return [{ text: step, scaled: false }];
  let textBefore = '';
  return scaleStepParts(splitStepAmounts(step), scale).map((part) => {
    if (part.kind === 'text') {
      textBefore = part.text;
      return { text: part.text, scaled: false };
    }
    return { text: amountText(part, textBefore), scaled: true };
  });
}
