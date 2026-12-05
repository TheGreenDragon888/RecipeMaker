// PRESENTATION LAYER: the wording of Recipe detail's scale buttons (1/4× to 4×).
import { formatKitchenAmount } from './quantity';

/** "1/4×", "1/2×", "1×", "2×", "4×", as the board writes them. */
export function formatScaleLabel(scale: number): string {
  return `${formatKitchenAmount(scale)}×`;
}

const SPOKEN: Record<number, string> = {
  0.25: 'Quarter amounts',
  0.5: 'Half amounts',
  1: 'Amounts as written',
  2: 'Double amounts',
  4: 'Quadruple amounts',
};

/** What a screen reader says for a scale button; "1/4×" read aloud is unclear. */
export function formatScaleSpoken(scale: number): string {
  return SPOKEN[scale] ?? `${formatScaleLabel(scale)} amounts`;
}
