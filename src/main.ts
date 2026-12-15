// COMPOSITION ROOT: the one place concrete data implementations are wired into services.
// Call once at app startup. Device-only (it opens the real database), so it is verified in Expo Go.
import { createRecipeServices, type RecipeServices } from './createRecipeServices';
import { openRecipeDatabase } from './data/openRecipeDatabase';
import { openUserDatabase } from './data/openUserDatabase';
import { imageBaseUrlFrom } from './data/recipePhotos';
import { SqliteBookmarkRepository } from './data/SqliteBookmarkRepository';
import { SqlitePantryRepository } from './data/SqlitePantryRepository';
import { SqliteRecipeRepository } from './data/SqliteRecipeRepository';
import { UserDatabaseQueue } from './data/UserDatabaseQueue';

export async function startRecipeServices(): Promise<RecipeServices> {
  const db = await openRecipeDatabase();
  // The recipe photos' host, from .env.local. Expo builds EXPO_PUBLIC_ settings into the app, so this is
  // a public address, never a secret. Written out in full: Expo only replaces process.env.EXPO_PUBLIC_….
  // Without it (or if it isn't https) recipes have no photos and the cards keep their tinted tiles.
  const imageBaseUrl = imageBaseUrlFrom(process.env.EXPO_PUBLIC_RECIPE_IMAGE_BASE_URL);
  // user.db opens the first time it is needed, so a problem with it never stops the recipes from opening.
  const userDatabase = new UserDatabaseQueue(openUserDatabase);
  return createRecipeServices(
    new SqliteRecipeRepository(db, imageBaseUrl),
    new SqlitePantryRepository(userDatabase),
    new SqliteBookmarkRepository(userDatabase),
  );
}
