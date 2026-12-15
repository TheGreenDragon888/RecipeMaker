import React from 'react';
import { Platform } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { RecipeServices } from '../../../src/createRecipeServices';
import { DockVisibilityProvider } from '../../../src/ui/DockVisibilityContext';
import { RecipeServicesProvider } from '../../../src/ui/RecipeServicesContext';
import { PantryScreen } from '../../../src/ui/screens/PantryScreen';
import IndexRoute from '../../../app/(tabs)/index';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lastProps } from '../../support/recordProps';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), setParams: jest.fn() }, useLocalSearchParams: jest.fn(() => ({})) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: jest.fn() }));
jest.mock('../../../src/ui/screens/PantryScreen', () => {
  const { recordProps } = jest.requireActual('../../support/recordProps');
  const actual = jest.requireActual('../../../src/ui/screens/PantryScreen');
  return { PantryScreen: recordProps(actual.PantryScreen) };
});

const services = {
  suggestIngredients: jest.fn(),
  getPantryCatalog: jest.fn().mockResolvedValue({ units: {}, seasoningGroups: [] }),
  loadSavedPantry: jest.fn().mockResolvedValue({ pantry: [], seasoningsOn: [], changes: [] }),
  savePantry: jest.fn().mockResolvedValue(undefined),
  // Never replies, so a test about a request's wiring doesn't change the pantry after it ends.
  deductRecipeFromPantry: jest.fn(() => new Promise(() => {})),
} as unknown as RecipeServices;

const onSheetShownChange = jest.fn();
const renderRoute = () =>
  render(
    <DockVisibilityProvider onSheetShownChange={onSheetShownChange}>
      <RecipeServicesProvider start={() => Promise.resolve(services)}>
        <IndexRoute />
      </RecipeServicesProvider>
    </DockVisibilityProvider>,
  );

const screenProps = () => lastProps(PantryScreen);

/** The insets inside a tab: a 34 px home indicator, on both platforms. */
const onAndroid = () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 47, right: 0, bottom: 34, left: 0 });
};
const onIOS = () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.mocked(useSafeAreaInsets).mockReturnValue({ top: 47, right: 0, bottom: 34, left: 0 });
};

beforeEach(onAndroid);

describe('index route', () => {
  it('leaves room for the dock above the home indicator on Android', async () => {
    await renderRoute();
    expect(screenProps().bottomClearance).toBe(110);
  });

  it('leaves room for the dock above the home indicator on iOS', async () => {
    onIOS();
    await renderRoute();
    expect(screenProps().bottomClearance).toBe(110);
  });

  it('passes the bottom inset, so the amount sheet can rise above the keyboard', async () => {
    await renderRoute();
    expect(screenProps().bottomInset).toBe(34);
  });

  it('renders the pantry screen with the started services', async () => {
    await renderRoute();
    expect(screenProps().services).toBe(services);
  });

  it('opens the results route with the pantry list when recipes are requested', async () => {
    await renderRoute();
    await act(async () => screenProps().onFindRecipes(['tomato', 'egg']));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/results', params: { pantry: '["tomato","egg"]' } });
  });

  it('tells the tabs layout when a sheet shows, so the dock moves out of its way', async () => {
    await renderRoute();
    await act(async () => screenProps().onSheetShownChange?.(true));
    expect(onSheetShownChange).toHaveBeenLastCalledWith(true);
  });
});

describe('index route and "Use Ingredients"', () => {
  it('passes the request in its params to the screen', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ useRecipe: '7', useScale: '2', useKey: '1' });
    await renderRoute();
    expect(screenProps().useRequest).toEqual({ recipeId: 7, scale: 2, key: '1' });
  });

  it('passes no request when its params hold none', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({});
    await renderRoute();
    expect(screenProps().useRequest).toBeNull();
  });

  it('clears the request from its params once the screen has used it', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({});
    await renderRoute();
    await act(async () => screenProps().onUseRequestHandled?.());
    expect(router.setParams).toHaveBeenCalledWith({ useRecipe: undefined, useScale: undefined, useKey: undefined });
  });
});
