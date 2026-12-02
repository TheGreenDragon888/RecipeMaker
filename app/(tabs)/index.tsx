// PRESENTATION LAYER (route "/"): the pantry screen. Thin wrapper: services in, navigation out.
import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CLEARED_PANTRY_USE_PARAMS, pantryToParam, pantryUseFromParams } from '../../src/ui/navigation/routeParams';
import { useReportSheetShown } from '../../src/ui/DockVisibilityContext';
import { dockClearance } from '../../src/ui/platform/dockLayout';
import { useRecipeServices } from '../../src/ui/RecipeServicesContext';
import { PantryScreen } from '../../src/ui/screens/PantryScreen';

export default function IndexRoute() {
  const services = useRecipeServices();
  const insets = useSafeAreaInsets();
  const reportSheetShown = useReportSheetShown();
  // Recipe detail's "Use Ingredients" arrives as params; the screen applies it once and the params are cleared.
  const useRequest = pantryUseFromParams(useLocalSearchParams());
  return (
    <PantryScreen
      services={services}
      bottomClearance={dockClearance(insets.bottom)}
      bottomInset={insets.bottom}
      onSheetShownChange={reportSheetShown}
      onFindRecipes={(pantry) => router.push({ pathname: '/results', params: { pantry: pantryToParam(pantry) } })}
      useRequest={useRequest}
      onUseRequestHandled={() => router.setParams(CLEARED_PANTRY_USE_PARAMS)}
    />
  );
}
