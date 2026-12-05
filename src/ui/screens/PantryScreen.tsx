// PRESENTATION LAYER: "My Pantry" — the user lists the ingredients they have, with autocomplete.
// Only ingredients in the database can be added: a tapped suggestion, or typed text that findIngredient
// recognizes. Each ingredient has an amount in its pantry unit (− / +, up to 99; − removes it when one step
// would leave nothing). Tapping the amount opens the amount sheet, to type an amount or show the item in
// another unit (2 cups as 32 tbsp), or to remove it (its Remove button, or saving 0). Every removal shows a
// notice with Undo for 5 seconds, which puts the item back as it was. Seasonings are switched on and off in the seasoning tray instead, and
// staples aren't added, since recipes already assume them. Only one of the tray and the sheet is open at a time.
// Amounts and units are display only: onFindRecipes gets the names of the list's ingredients and of the
// seasonings that are on, and the Results screen runs the pantry search with them.
// The list and the seasonings are kept between launches: the saved pantry loads when the screen opens (adding
// waits for it), and every change after that is saved. If it can't load, nothing is saved that session, so the
// saved pantry it couldn't read isn't overwritten.
// Recipe detail's "Use Ingredients" comes back here as a request (the route's params): once the saved pantry has
// loaded, this screen takes the recipe's amounts out of its own list (it stays the one place the pantry is saved
// from) and offers Undo for 5 seconds.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { RecipeServices } from '../../createRecipeServices';
import type { IngredientSuggestion } from '../../domain/ingredientSuggestion';
import {
  addPantryItem,
  canIncreasePantryQuantity,
  decreasePantryQuantity,
  decreaseRemovesPantryItem,
  increasePantryQuantity,
  pantryNamesForMatching,
  pantryStepUnit,
  removePantryItem,
  restorePantryItem,
  setPantryItemAmount,
  shownPantryAmount,
  toggleSeasoning,
  turnOnSeasoning,
  type PantryItem,
} from '../../domain/pantry';
import { pantryKindOf, type PantryCatalog } from '../../domain/pantryCatalog';
import { pantryUnitChoices, type UnitChoice } from '../../domain/unitConversions';
import { AmountSheet } from '../components/AmountSheet';
import { BottomSheet } from '../components/BottomSheet';
import { ClearFieldButton } from '../components/ClearFieldButton';
import { Icon } from '../components/Icon';
import { PantryItemRow } from '../components/PantryItemRow';
import { PressableScale } from '../components/PressableScale';
import { PrimaryButton } from '../components/PrimaryButton';
import { SeasoningDrawer } from '../components/SeasoningDrawer';
import { SuggestionList } from '../components/SuggestionList';
import { TapAwayToDismiss } from '../components/TapAwayToDismiss';
import { formatMealTagline } from '../format/mealTagline';
import {
  formatFindRecipesLabel,
  formatRemovedNotice,
  formatRestoreChanges,
  formatSeasoningAdded,
  formatStapleAssumed,
  formatNothingToUse,
  formatUndoRemoveLabel,
  formatUndoUseLabel,
  formatUnknownIngredient,
  formatUsedIngredients,
} from '../format/pantryInfo';
import type { PantryUseRequest } from '../navigation/routeParams';
import { dockSpot } from '../platform/dockLayout';
import { colors, dock, fonts, fontSize, radii, shadows, spacing } from '../theme';

type Props = {
  services: RecipeServices;
  onFindRecipes: (pantry: string[]) => void;
  /** The clock that picks the tagline; tests pass a fixed time. */
  now?: () => Date;
  /** Room to leave at the bottom for the tab bar (platform/dockLayout's dockClearance). Defaults to the board's. */
  bottomClearance?: number;
  /** The safe area's bottom inset, so the amount sheet can rise above the keyboard (see platform/keyboardLift). */
  bottomInset?: number;
  /** Called with true while a sheet shows (the dock must move out of its way) and false once it's gone. */
  onSheetShownChange?: (shown: boolean) => void;
  /** Recipe detail's "Use Ingredients": a recipe to take out of the pantry. Each key is used once. */
  useRequest?: PantryUseRequest | null;
  /** Called once a request is dealt with, so the route can clear it from its params. */
  onUseRequestHandled?: () => void;
};

/** Which sheet is open: the seasoning tray, or the amount sheet for one ingredient. Never both. */
type OpenPanel = { kind: 'seasonings' } | { kind: 'amount'; name: string; opening: number } | null;

export function PantryScreen({
  services,
  onFindRecipes,
  now = () => new Date(),
  bottomClearance = dock.clearance,
  bottomInset = 0,
  onSheetShownChange,
  useRequest = null,
  onUseRequestHandled,
}: Props) {
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [text, setText] = useState('');
  const [suggestions, setSuggestions] = useState<IngredientSuggestion[]>([]);
  /**
   * A one-line message under the field, or null. Information ("Paprika is on in Seasonings.") hides itself
   * after NOTICE_MS; problems (suggestions failed, unknown ingredient) stay until the user types.
   */
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeOpacity = useRef(new Animated.Value(1)).current;
  const [focused, setFocused] = useState(false);
  /** Where the dropdown's top goes: just under the field, from the field's area as measured on screen. */
  const [dropdownTop, setDropdownTop] = useState<number | undefined>(undefined);
  // Numbers each request so a slow reply for older text can't act on newer text.
  const latestRequest = useRef(0);
  /**
   * True from the field losing focus until it is focused again. The dropdown is closed meanwhile, so a suggestion
   * reply that arrives in that time is dropped. (It isn't done with latestRequest, which would also cancel an
   * ingredient the Done key was still looking up.)
   */
  const fieldBlurred = useRef(false);
  /** Units and the seasoning tray, loaded once. Until it loads (or if it fails), items get no unit and there's no tray. */
  const [catalog, setCatalog] = useState<PantryCatalog>(EMPTY_CATALOG);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [seasoningsOn, setSeasoningsOn] = useState<string[]>([]);
  /** Where the saved pantry is: still loading, loaded (so changes are saved), or failed (so they aren't). */
  const [restore, setRestore] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [panel, setPanel] = useState<OpenPanel>(null);
  /** Counts openings of the amount sheet, so each one starts a fresh draft. */
  const openings = useRef(0);
  const trayOpen = panel?.kind === 'seasonings';
  const amountItem = panel?.kind === 'amount' ? pantry.find((item) => item.name === panel.name) : undefined;
  /** Whether the seasoning tray, and the amount sheet, are over the dock's spot as they move. */
  const [trayCoversDock, setTrayCoversDock] = useState(false);
  const [amountCoversDock, setAmountCoversDock] = useState(false);
  const spot = dockSpot(bottomInset);

  // While a sheet is over the dock's spot, the dock must move out of its way, so the sheet can reach the bottom of
  // the screen; it comes back as soon as the sheet leaves it room.
  const sheetShown = trayCoversDock || amountCoversDock;
  const latestOnSheetShownChange = useRef(onSheetShownChange);
  latestOnSheetShownChange.current = onSheetShownChange;
  useEffect(() => {
    latestOnSheetShownChange.current?.(sheetShown);
  }, [sheetShown]);
  // Leaving with a sheet open (the screen goes away) must not leave the dock hidden.
  useEffect(() => () => latestOnSheetShownChange.current?.(false), []);

  useEffect(() => {
    noticeOpacity.setValue(1);
    if (!notice?.hidesItself) return;
    const fade = setTimeout(() => {
      Animated.timing(noticeOpacity, { toValue: 0, duration: NOTICE_FADE_MS, useNativeDriver: true }).start(({ finished }) => {
        if (finished) setNotice((current) => (current === notice ? null : current));
      });
    }, (notice.lastsMs ?? NOTICE_MS) - NOTICE_FADE_MS);
    return () => {
      clearTimeout(fade);
      noticeOpacity.stopAnimation();
    };
  }, [notice, noticeOpacity]);

  useEffect(() => {
    let current = true;
    services.getPantryCatalog().then(
      (loaded) => {
        if (current) setCatalog(loaded);
      },
      () => {
        if (current) setCatalogFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [services]);

  useEffect(() => {
    let current = true;
    services.loadSavedPantry().then(
      (restored) => {
        if (!current) return;
        setPantry(restored.pantry);
        setSeasoningsOn(restored.seasoningsOn);
        setRestore('ready');
        // Stays until the user types: it shows at launch, when a notice that fades is easy to miss.
        if (restored.changes.length > 0) setNotice(problem(formatRestoreChanges(restored.changes)));
      },
      () => {
        if (!current) return;
        setRestore('failed');
        setNotice(problem('Couldn’t load your saved pantry, so changes won’t be saved this time.'));
      },
    );
    return () => {
      current = false;
    };
  }, [services]);

  // Saves every change once the saved pantry has loaded, starting with the loaded pantry itself (which keeps
  // what fitting it to the recipe data changed).
  useEffect(() => {
    if (restore !== 'ready') return;
    services.savePantry(pantry, seasoningsOn).catch(() => setNotice(problem('Couldn’t save your pantry.')));
  }, [services, restore, pantry, seasoningsOn]);

  // "Use Ingredients" from Recipe detail: once the saved pantry has loaded, take the recipe's amounts out of this
  // list. The save above stores the result, and Undo puts the list back as it was.
  const usedRequestKey = useRef<string | null>(null);
  useEffect(() => {
    if (!useRequest || restore === 'loading' || usedRequestKey.current === useRequest.key) return;
    usedRequestKey.current = useRequest.key;
    onUseRequestHandled?.();
    if (restore === 'failed') {
      setNotice(problem('Couldn’t use the ingredients, because your saved pantry didn’t load.'));
      return;
    }
    const before = pantry;
    services.deductRecipeFromPantry(useRequest.recipeId, useRequest.scale, { items: before, seasoningsOn }).then(
      ({ recipeName, pantry: after }) => {
        const changed = after.length !== before.length || after.some((item, i) => item !== before[i]);
        if (!changed) return setNotice(information(formatNothingToUse(recipeName)));
        setPantry(after);
        setNotice({
          text: formatUsedIngredients(recipeName),
          hidesItself: true,
          lastsMs: UNDO_NOTICE_MS,
          action: {
            label: 'Undo',
            accessibilityLabel: formatUndoUseLabel(recipeName),
            onPress: () => {
              setPantry(before);
              setNotice(null);
            },
          },
        });
      },
      () => setNotice(problem('Couldn’t use the ingredients.')),
    );
  }, [services, useRequest, onUseRequestHandled, restore, pantry, seasoningsOn]);

  /** Asks for the suggestions for some text and shows them, unless newer text (or the field losing focus) overtakes the reply. */
  function lookUpSuggestions(value: string) {
    const request = ++latestRequest.current;
    if (!value.trim()) {
      setSuggestions([]);
      return;
    }
    services.suggestIngredients(value).then(
      (found) => {
        if (request === latestRequest.current && !fieldBlurred.current) setSuggestions(found);
      },
      () => {
        if (request !== latestRequest.current) return;
        setSuggestions([]);
        setNotice(problem("Couldn't load suggestions"));
      },
    );
  }

  function changeText(value: string) {
    setText(value);
    setNotice(null);
    lookUpSuggestions(value);
  }

  /** The field lost focus (a tap away, the amount sheet closing the keyboard): its dropdown goes, its text stays. */
  function leaveField() {
    setFocused(false);
    fieldBlurred.current = true;
    setSuggestions([]);
  }

  /** Back in the field: the suggestions for the text still in it come back (a notice is left as it is). */
  function enterField() {
    setFocused(true);
    fieldBlurred.current = false;
    if (text.trim()) lookUpSuggestions(text);
  }

  /** Adds a picked ingredient: a list item in its unit, a seasoning switched on, or a staple (not added). */
  function add(ingredient: string) {
    const kind = pantryKindOf(catalog, ingredient);
    if (kind.kind === 'count') setPantry((current) => addPantryItem(current, ingredient, kind.unit));
    if (kind.kind === 'seasoning') setSeasoningsOn((current) => turnOnSeasoning(current, ingredient));
    latestRequest.current += 1; // Replies still on their way are for text we're clearing.
    setText('');
    setSuggestions([]);
    if (kind.kind === 'seasoning') setNotice(information(formatSeasoningAdded(ingredient)));
    else if (kind.kind === 'staple') setNotice(information(formatStapleAssumed(ingredient)));
    else setNotice(null);
  }

  /** Done key: add the ingredient the text names, else the first suggestion for it, else say it's unknown. */
  async function submit() {
    const typed = text;
    if (!typed.trim()) return;
    const request = ++latestRequest.current;
    const stillCurrent = () => request === latestRequest.current;
    try {
      const known = await services.findIngredient(typed);
      if (!stillCurrent()) return;
      if (known) return add(known);
      const suggested = await services.suggestIngredients(typed);
      if (!stillCurrent()) return;
      if (suggested.length > 0) return add(suggested[0].ingredient);
      setSuggestions([]);
      setNotice(problem(formatUnknownIngredient(typed)));
    } catch {
      if (stillCurrent()) setNotice(problem("Couldn't check that ingredient"));
    }
  }

  function increase(name: string) {
    setPantry((current) => increasePantryQuantity(current, name));
  }

  /** − on a row: one step down, or out of the list (with Undo) when one step or less is left. */
  function decrease(name: string) {
    const item = pantry.find((candidate) => candidate.name === name);
    if (item && decreaseRemovesPantryItem(item)) return remove(name);
    setPantry((current) => decreasePantryQuantity(current, name));
  }

  /**
   * Takes an ingredient out of the list (closing its amount sheet if open) and offers Undo, which puts it back
   * as it was: same amount, same unit shown, same place.
   */
  function remove(name: string) {
    const index = pantry.findIndex((item) => item.name === name);
    if (index === -1) return;
    const removed = pantry[index];
    setPantry((current) => removePantryItem(current, name));
    setPanel((current) => (current?.kind === 'amount' && current.name === name ? null : current));
    setNotice({
      text: formatRemovedNotice(name),
      hidesItself: true,
      lastsMs: UNDO_NOTICE_MS,
      action: {
        label: 'Undo',
        accessibilityLabel: formatUndoRemoveLabel(name),
        onPress: () => {
          setPantry((current) => restorePantryItem(current, removed, index));
          setNotice(null);
        },
      },
    });
  }

  function toggle(name: string) {
    setSeasoningsOn((current) => toggleSeasoning(current, name));
  }

  /** Opens the amount sheet for one ingredient (closing the tray, and the add field's keyboard). */
  function editAmount(name: string) {
    Keyboard.dismiss();
    openings.current += 1;
    setPanel({ kind: 'amount', name, opening: openings.current });
  }

  function saveAmount(name: string, amount: number, unit: string | null) {
    setPantry((current) => setPantryItemAmount(current, name, amount, unit));
    setPanel(null);
  }

  /** Closes a panel only if it is still the one open (a tray settling after a drag can't close the sheet). */
  const close = (kind: 'seasonings' | 'amount') => setPanel((current) => (current?.kind === kind ? null : current));

  const unitChoices = (item: PantryItem): UnitChoice[] => (item.unit ? pantryUnitChoices(item.name, item.unit) : []);

  const names = pantryNamesForMatching(pantry, seasoningsOn);
  const loading = restore === 'loading';
  // Hidden until the saved pantry loads, so no seasoning is switched before the saved ones arrive.
  const hasTray = catalog.seasoningGroups.length > 0 && !loading;
  const listBottom = bottomClearance + FIND_BUTTON_SPACE + (hasTray ? TRAY_HANDLE_SPACE : 0);

  return (
    // The tap-away wrapper goes around the parts that don't scroll (the header and field, the dropdown), never around
    // the list: a view that takes a touch on a blank spot would stop the list scrolling from that spot, and most of a
    // row is blank (see TapAwayToDismiss). The list closes the keyboard for its own blank spots.
    <View style={styles.screen}>
      <TapAwayToDismiss fill={false}>
        <View style={styles.header}>
          <Text style={styles.title}>My Pantry</Text>
          <Text style={styles.tagline} numberOfLines={1}>
            {formatMealTagline(now().getHours())}
          </Text>
        </View>
  
        <View
          style={styles.addArea}
          testID="add-area"
          onLayout={(event) => {
            const { y, height } = event.nativeEvent.layout;
            setDropdownTop(y + height + spacing.sm);
          }}
        >
          <View style={[styles.field, focused && styles.fieldFocused]}>
            <Icon name="search" size={18} color={colors.textMuted} />
            <TextInput
              accessibilityLabel="Add an ingredient"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
              onBlur={leaveField}
              onChangeText={changeText}
              onFocus={enterField}
              onSubmitEditing={submit}
              placeholder="Add an ingredient…"
              placeholderTextColor={colors.textMuted}
              returnKeyType="done"
              style={styles.input}
              submitBehavior="submit"
              value={text}
            />
            {text ? <ClearFieldButton label="Clear ingredient" onPress={() => changeText('')} /> : null}
          </View>
        </View>
      </TapAwayToDismiss>

      <ScrollView style={styles.list} contentContainerStyle={[styles.listContent, { paddingBottom: listBottom }]} keyboardShouldPersistTaps="handled">
        {catalogFailed ? <Text style={styles.hint}>Couldn’t load units and seasonings.</Text> : null}
        {loading ? (
          <ActivityIndicator accessibilityLabel="Loading your pantry" color={colors.accent} style={styles.loading} />
        ) : pantry.length === 0 ? (
          <Text style={styles.hint}>Add the ingredients you have.</Text>
        ) : (
          pantry.map((item) => {
            const shown = shownPantryAmount(item);
            const stepUnit = pantryStepUnit(item);
            return (
              <PantryItemRow
                key={item.name}
                name={item.name}
                quantity={shown.amount}
                unit={shown.unit}
                approximate={shown.approximate}
                stepUnit={stepUnit !== shown.unit ? stepUnit : null}
                canIncrease={canIncreasePantryQuantity(item)}
                decreaseRemoves={decreaseRemovesPantryItem(item)}
                onIncrease={() => increase(item.name)}
                onDecrease={() => decrease(item.name)}
                onEditAmount={() => editAmount(item.name)}
                hasOtherUnits={unitChoices(item).length > 1}
              />
            );
          })
        )}
      </ScrollView>

      <View style={[styles.footer, { bottom: bottomClearance }]}>
        <PrimaryButton
          label={formatFindRecipesLabel(names.length)}
          onPress={() => onFindRecipes(names)}
          disabled={names.length === 0}
          showArrow
        />
      </View>

      {hasTray ? (
        <SeasoningDrawer
          groups={catalog.seasoningGroups}
          on={seasoningsOn}
          bottomInset={bottomInset}
          handleBottom={bottomClearance + TRAY_HANDLE_OFFSET}
          open={trayOpen}
          onOpen={() => setPanel({ kind: 'seasonings' })}
          onClose={() => close('seasonings')}
          onToggle={toggle}
          dockSpot={spot}
          onCoversDockChange={setTrayCoversDock}
        />
      ) : null}

      <BottomSheet
        open={amountItem !== undefined}
        bottomInset={bottomInset}
        closeLabel="Close without saving"
        label="Amount and unit"
        dockSpot={spot}
        onCoversDockChange={setAmountCoversDock}
        onClose={() => close('amount')}
      >
        {(dragHandlers) =>
          amountItem && panel?.kind === 'amount' ? (
            <AmountSheet
              key={panel.opening}
              item={amountItem}
              choices={unitChoices(amountItem)}
              onSave={(amount, unit) => saveAmount(amountItem.name, amount, unit)}
              onRemove={() => remove(amountItem.name)}
              onClose={() => close('amount')}
              dragHandlers={dragHandlers}
            />
          ) : null
        }
      </BottomSheet>

      {/*
        The suggestions and notices float from the screen itself, just under the field. Android clips a view to
        its parent's edges here, so hanging them out of the field's area would leave them undrawn. Last, so
        they're drawn over the list, the tray and the sheet, as the field's area was.
      */}
      {suggestions.length > 0 || notice ? (
        <TapAwayToDismiss fill={false} style={[styles.dropdown, { top: dropdownTop }]} testID="field-dropdown">
          {suggestions.length > 0 ? <SuggestionList suggestions={suggestions} typed={text} onSelect={add} /> : null}
          {notice ? (
            // Android fades the notice as one picture, not its box and words separately (see AGENTS.md §5.2).
            <Animated.View testID="notice" needsOffscreenAlphaCompositing style={{ opacity: noticeOpacity }}>
              {notice.action ? (
                <View style={[styles.noticeBox, styles.noticeRow]}>
                  <Text style={[styles.noticeText, styles.noticeRowText]}>{notice.text}</Text>
                  <PressableScale
                    size="small"
                    accessibilityRole="button"
                    accessibilityLabel={notice.action.accessibilityLabel}
                    onPress={notice.action.onPress}
                    hitSlop={spacing.sm}
                    style={styles.noticeAction}
                  >
                    <Text style={styles.noticeActionText}>{notice.action.label}</Text>
                  </PressableScale>
                </View>
              ) : (
                <Text style={[styles.noticeBox, styles.noticeText]}>{notice.text}</Text>
              )}
            </Animated.View>
          ) : null}
        </TapAwayToDismiss>
      ) : null}
    </View>
  );
}

/** A notice under the field. One that hides itself lasts lastsMs (NOTICE_MS if not given); action is a button in it (Undo). */
type Notice = {
  text: string;
  hidesItself: boolean;
  lastsMs?: number;
  action?: { label: string; accessibilityLabel: string; onPress: () => void };
};
const information = (text: string): Notice => ({ text, hidesItself: true });
const problem = (text: string): Notice => ({ text, hidesItself: false });

/** How long an information notice stays, including its fade-out at the end. */
const NOTICE_MS = 3000;
/** How long the Undo notice after a removal stays: longer, since it has a button to reach. */
const UNDO_NOTICE_MS = 5000;
const NOTICE_FADE_MS = 200;

/** The find button's height (about 54 px) plus a gap, for the list's bottom padding. */
const FIND_BUTTON_SPACE = 70;
/** The closed tray handle's bottom edge sits this far above the find button's (the board: 162 px vs 100 px). */
const TRAY_HANDLE_OFFSET = 62;
/** The handle's height (52 px) plus a gap, added to the list's bottom padding when the handle shows. */
const TRAY_HANDLE_SPACE = 62;

const EMPTY_CATALOG: PantryCatalog = { units: {}, seasoningGroups: [] };

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.screenTop,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.xs,
  },
  title: { fontFamily: fonts.heading, fontSize: fontSize.pantryTitle, color: colors.text },
  // Caveat's slanted glyphs stick out past their box, and Android clips text at the box's edge,
  // so the padding keeps the last "?" whole.
  tagline: { flexShrink: 1, paddingRight: spacing.xs, fontFamily: fonts.handwritten, fontSize: 20, color: colors.accent },
  addArea: { marginTop: spacing.lg, marginBottom: 6, marginHorizontal: spacing.screen },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  fieldFocused: { borderWidth: 1.5, borderColor: colors.accent },
  // paddingHorizontal 0: Android adds its own side padding to a TextInput; the field already has it.
  input: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: fontSize.input,
    color: colors.text,
    paddingVertical: 10,
    paddingHorizontal: 0,
  },
  // Floats over the pantry list, the same width as the text field (its top is set in the JSX). Android draws
  // the screen's views in order of elevation first, so it needs the find button's elevation to cover it.
  dropdown: {
    position: 'absolute',
    left: spacing.screen,
    right: spacing.screen,
    gap: spacing.sm,
    elevation: shadows.floatingButton.elevation,
  },
  noticeBox: {
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  noticeText: { fontFamily: fonts.regular, fontSize: fontSize.caption, color: colors.textSecondary },
  // A notice with a button (Undo): the text, then the button at the end of the line.
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  noticeRowText: { flex: 1 },
  noticeAction: { paddingVertical: spacing.xs, paddingHorizontal: spacing.sm },
  noticeActionText: { fontFamily: fonts.heavy, fontSize: fontSize.caption, color: colors.accent },
  list: { flex: 1 },
  // The bottom padding, set in the JSX, lets the last ingredient scroll above the find button and the dock.
  listContent: { paddingTop: 6, paddingHorizontal: spacing.screen },
  hint: { paddingVertical: spacing.lg, fontFamily: fonts.regular, fontSize: fontSize.body, color: colors.textSecondary },
  loading: { paddingVertical: spacing.lg, alignSelf: 'flex-start' },
  // Floats over the list, just above the bottom dock, as on the board (its bottom is set in the JSX).
  // Android draws this view's shadow under all of it, so it would show through the see-through disabled
  // button as a box; the solid fill, the same shape as the button, hides it.
  footer: {
    position: 'absolute',
    left: spacing.screen,
    right: spacing.screen,
    borderRadius: radii.lg,
    backgroundColor: colors.background,
    ...shadows.floatingButton,
  },
});
