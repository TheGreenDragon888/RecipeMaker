// PRESENTATION LAYER: the playful handwritten lines beside the Bookmarks and All Recipes titles. Each screen picks one
// when it first opens; tab screens stay loaded while the app runs, so the line stays until the app restarts.

/** The splash list's lines, written as given, then the design board's Bookmarks line. */
export const SPLASH_TEXTS: readonly string[] = [
  "what'chu lookin' for?",
  "what's cookin' good lookin'?",
  "you 'boutta blow this up",
  'get yo oven pre-HEATED',
  'some lovely recipes you got',
  "as long as there's garlic",
  'I love onions',
  'ready for the smells?',
  "let's make something good",
  'I love you; text me back',
  "what'chu lookin' for, fool?",
];

/** The line for a random number from 0 up to 1 (Math.random's range); each line gets an equal share. */
export function pickSplashText(random: number): string {
  const index = Math.min(Math.floor(random * SPLASH_TEXTS.length), SPLASH_TEXTS.length - 1);
  return SPLASH_TEXTS[index];
}
