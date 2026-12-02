import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { pantryUseParams, recipeHref, recipeIdFromParam } from '../../src/ui/navigation/routeParams';
import { useFocusRefreshKey } from '../../src/ui/navigation/useFocusRefreshKey';
import { useRecipeServices } from '../../src/ui/RecipeServicesContext';
import { RecipeDetailScreen } from '../../src/ui/screens/RecipeDetailScreen';

/** How many times "Use Ingredients" was pressed this session, so each request gets its own key. */
let usesSoFar = 0;

export default function RecipeRoute() {
  const services = useRecipeServices();
  const { id } = useLocalSearchParams();
  const refreshKey = useFocusRefreshKey();
  return (
    <RecipeDetailScreen
      services={services}
      recipeId={recipeIdFromParam(id)}
      onOpenRecipe={(recipeId) => router.push(recipeHref(recipeId))}
      onBack={() => router.back()}
      // dismissTo unwinds the stack to the Pantry screen, so the pantry list is still there.
      onReturnToPantry={() => router.dismissTo('/')}
      // The Pantry screen takes the amounts out of the list it holds (see PantryScreen's useRequest).
      onUseIngredients={(recipeId, scale) => {
        usesSoFar += 1;
        router.dismissTo({ pathname: '/', params: pantryUseParams({ recipeId, scale, key: String(usesSoFar) }) });
      }}
      refreshKey={refreshKey}
    />
  );
}
