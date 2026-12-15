// TOOLING (not shipped in the app): reads reject.txt, the hand-made list of recipes whose photo turned out
// to be wrong when the contact sheet was checked (one recipe id per line; a note may follow a #).

export function parseRejectList(text: string): Set<number> {
  const ids = new Set<number>();
  text.split('\n').forEach((line, index) => {
    const value = line.split('#')[0].trim();
    if (value === '') return;
    if (!/^\d+$/.test(value)) throw new Error(`reject list, line ${index + 1}: "${value}" is not a recipe id`);
    ids.add(Number(value));
  });
  return ids;
}
