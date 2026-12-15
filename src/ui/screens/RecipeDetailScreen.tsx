// PRESENTATION LAYER: one recipe — times, servings, ingredients (each checked against the saved pantry, with a
// legend), steps, its source and similar recipes, with the board's bookmark button in the footer. The scale
// buttons beside the Ingredients heading (1/4× to 4×) multiply the amounts, servings, yield and step amounts, and
// the pantry is checked again at that scale; every recipe opens at 1×. The footer has the board's bookmark button,
// "Return to Pantry" (outlined) and "Use Ingredients", which goes back to the Pantry to take the recipe's amounts
// (at the scale shown) out of it; it's greyed out when the pantry has nothing the recipe would take. The banner shows
// the recipe's large photo with a credit naming its site; a recipe with no photo, or one only big enough for a card
// (no bannerUrl), keeps the tinted banner with an icon, and so does a photo that can't load. The board's status pill
// on the banner is left out: no data or service rule backs it yet.
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RecipeServices } from '../../createRecipeServices';
import { RecipeNotFoundError } from '../../domain/errors';
import { orderIngredientLines } from '../../domain/ingredientOrder';
import type { PantryCheck } from '../../domain/pantryCheck';
import { hasPantryItemsToUse } from '../../domain/pantryDeduct';
import type { Recipe, RecipeSummary } from '../../domain/recipe';
import { scaleIngredientsBy, scaleServings, scaleYield } from '../../domain/scaleIngredients';
import type { RecipeDetail } from '../../services/getRecipeDetail';
import { BackButton } from '../components/BackButton';
import { BookmarkButton } from '../components/BookmarkButton';
import { Icon } from '../components/Icon';
import { IngredientRow } from '../components/IngredientRow';
import { NoticeBar } from '../components/NoticeBar';
import { PantryCheckLegend } from '../components/PantryCheckLegend';
import { PrimaryButton } from '../components/PrimaryButton';
import { RecipeCard } from '../components/RecipeCard';
import { RecipeImage } from '../components/RecipeImage';
import { ScaleButtons } from '../components/ScaleButtons';
import { SourceCard } from '../components/SourceCard';
import { StateMessage } from '../components/StateMessage';
import { StepItem } from '../components/StepItem';
import { formatIngredientLine } from '../format/ingredientLine';
import { legendMarks } from '../format/pantryCheck';
import { scaledStepSegments } from '../format/stepText';
import {
  formatIngredientGroupHeading,
  formatPhotoCredit,
  formatServes,
  formatTimes,
  formatYield,
  groupIngredientsByComponent,
} from '../format/recipeInfo';
import { colors, fonts, fontSize, radii, spacing } from '../theme';
import { useRecipeBookmarks } from '../useRecipeBookmarks';
import { useRecipeReadiness } from '../useRecipeReadiness';

/** Keeps the notice bar just above the footer's buttons. */
const NOTICE_ABOVE_FOOTER = 92;

type Props = {
  services: RecipeServices;
  /** Null when the URL doesn't hold a valid recipe id. */
  recipeId: number | null;
  onOpenRecipe: (recipeId: number) => void;
  onBack: () => void;
  onReturnToPantry: () => void;
  /** "Use Ingredients": back to the Pantry, which takes this recipe's amounts at `scale` out of the pantry. */
  onUseIngredients: (recipeId: number, scale: number) => void;
  /** Opens the recipe's original page in the browser; tests pass a fake. */
  openLink?: (url: string) => Promise<unknown>;
  /** Changes when the screen comes back into view, so bookmarks and pantry changes made elsewhere show here. */
  refreshKey?: number;
};

type Load = { status: 'loading' } | { status: 'notFound' } | { status: 'failed' } | { status: 'done'; detail: RecipeDetail };

export function RecipeDetailScreen({
  services,
  recipeId,
  onOpenRecipe,
  onBack,
  onReturnToPantry,
  onUseIngredients,
  openLink = (url) => Linking.openURL(url),
  refreshKey = 0,
}: Props) {
  const { savedIds, toggle, saveFailed } = useRecipeBookmarks(services, refreshKey);
  const [load, setLoad] = useState<Load>(recipeId === null ? { status: 'notFound' } : { status: 'loading' });
  const [similar, setSimilar] = useState<RecipeSummary[]>([]);
  // How ready the similar recipes are is extra too: without it their cards are just plain.
  const { readiness: similarReadiness, watch: watchReadiness } = useRecipeReadiness(services, refreshKey);
  /** Each line's check against the saved pantry; null while loading, with no pantry, or when the check failed. */
  const [checks, setChecks] = useState<Map<number, PantryCheck> | null>(null);
  const [linkFailed, setLinkFailed] = useState(false);
  // The scale belongs to the recipe it was picked for, so a different recipe opens at 1× without an extra redraw.
  const [picked, setPicked] = useState<{ recipeId: number | null; scale: number }>({ recipeId, scale: 1 });
  const scale = picked.recipeId === recipeId ? picked.scale : 1;
  const pickScale = (next: number) => setPicked({ recipeId, scale: next });

  useEffect(() => {
    if (recipeId === null) return;
    // Replies for an earlier recipe id must not replace the recipe now on screen.
    let current = true;
    services.getRecipeDetail(recipeId).then(
      (detail) => {
        if (current) setLoad({ status: 'done', detail });
      },
      (error) => {
        if (current) setLoad({ status: error instanceof RecipeNotFoundError ? 'notFound' : 'failed' });
      },
    );
    // Similar recipes are extra: if they fail to load, the section just stays hidden.
    services.getSimilarRecipes(recipeId).then(
      (recipes) => {
        if (current) setSimilar(recipes);
      },
      () => {
        if (current) setSimilar([]);
      },
    );
    // A different recipe's circles must not show on this one while its own check loads.
    setChecks(null);
    return () => {
      current = false;
    };
  }, [services, recipeId]);

  useEffect(() => {
    if (recipeId === null) return;
    // The pantry checks are extra too: if they fail, the ingredients show without circles. At a new scale the
    // old circles stay until the new check arrives, and a reply for an earlier scale or recipe is dropped.
    let current = true;
    services.checkRecipeAgainstPantry(recipeId, scale).then(
      (result) => {
        if (current) setChecks(result);
      },
      () => {
        if (current) setChecks(null);
      },
    );
    return () => {
      current = false;
    };
  }, [services, recipeId, scale]);

  useEffect(() => watchReadiness(similar.map(({ id }) => id)), [similar, watchReadiness]);

  async function openSource(url: string) {
    setLinkFailed(false);
    try {
      await openLink(url);
    } catch {
      setLinkFailed(true);
    }
  }

  /** The mockup's photo banner, with the back button on it: the recipe's photo once it has loaded, if it has a large one. */
  const bannerFor = (recipe?: Recipe) => (
    <View style={styles.banner}>
      <Icon name="utensils" size={64} color={colors.blue} strokeWidth={1.4} />
      {recipe?.photo?.bannerUrl ? (
        <RecipeImage uri={recipe.photo.bannerUrl} thumbhash={recipe.photo.thumbhash}>
          <Text style={styles.photoCredit}>{formatPhotoCredit(recipe)}</Text>
        </RecipeImage>
      ) : null}
      <View style={styles.bannerBack}>
        <BackButton label="Back to recipes" onPress={onBack} overBanner />
      </View>
    </View>
  );

  function renderRecipe({ recipe, ingredients, seasonings }: RecipeDetail) {
    const yieldText = formatYield(scaleYield(recipe, scale));
    const lines = scaleIngredientsBy(ingredients, scale);
    const seasoningNames = new Set(seasonings);
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
        {bannerFor(recipe)}
        <View style={styles.content}>
          <Text style={styles.title}>{recipe.name}</Text>
          <View style={styles.meta}>
            <View style={styles.metaItem}>
              <Icon name="clock" size={15} color={colors.textSecondary} />
              <Text style={styles.metaText}>{formatTimes(recipe)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Icon name="people" size={15} color={colors.textSecondary} />
              <Text style={styles.metaText}>{formatServes(scaleServings(recipe, scale))}</Text>
            </View>
            {yieldText ? <Text style={styles.metaText}>{yieldText}</Text> : null}
          </View>

          <View style={styles.ingredientsHeading}>
            <Text style={styles.ingredientsTitle}>Ingredients</Text>
            <ScaleButtons scale={scale} onChange={pickScale} />
          </View>
          {checks ? <PantryCheckLegend marks={legendMarks([...checks.values()])} /> : null}
          {/* Each group is sorted on its own: by pantry check, seasonings first, then A to Z. */}
          {groupIngredientsByComponent(lines).map((group) => (
            <View key={group.component ?? ''}>
              {group.component ? (
                <Text style={styles.groupHeading}>{formatIngredientGroupHeading(group.component)}</Text>
              ) : null}
              {orderIngredientLines(group.ingredients, seasoningNames, checks).map((ingredient, index) => (
                <IngredientRow
                  key={ingredient.lineNumber}
                  text={formatIngredientLine(ingredient)}
                  check={checks?.get(ingredient.lineNumber)}
                  divider={index < group.ingredients.length - 1}
                />
              ))}
            </View>
          ))}

          <Text style={[styles.sectionTitle, styles.stepsTitle]}>Steps</Text>
          <View style={styles.steps}>
            {recipe.steps.map((step, index) => (
              <StepItem key={index} number={index + 1} segments={scaledStepSegments(step, scale)} />
            ))}
          </View>

          <View style={styles.source}>
            <Text style={[styles.sectionTitle, styles.sourceTitle]}>Source</Text>
            <SourceCard recipe={recipe} onOpen={() => openSource(recipe.sourceUrl)} />
            {linkFailed ? <Text style={styles.linkError}>Couldn't open the original recipe.</Text> : null}
          </View>

          {similar.length > 0 ? (
            <View>
              <Text style={styles.sectionTitle}>Similar recipes</Text>
              <View style={styles.similarList}>
                {similar.map((other) => (
                  <RecipeCard
                    key={other.id}
                    recipe={other}
                    readiness={similarReadiness.get(other.id) ?? null}
                    onPress={() => onOpenRecipe(other.id)}
                  />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    );
  }

  // The same checks the circles show decide whether "Use Ingredients" has anything to take.
  const canUseIngredients =
    load.status === 'done' && checks !== null && hasPantryItemsToUse(scaleIngredientsBy(load.detail.ingredients, scale), checks);

  return (
    <View style={styles.screen}>
      {/* Once the recipe is shown, the banner scrolls with it; until then it stays at the top. */}
      {load.status === 'done' ? null : bannerFor()}

      {load.status === 'loading' ? (
        <View style={styles.loading}>
          <ActivityIndicator accessibilityLabel="Loading recipe" color={colors.accent} />
        </View>
      ) : load.status === 'notFound' ? (
        <StateMessage message="Recipe not found." />
      ) : load.status === 'failed' ? (
        <StateMessage message="Couldn't load this recipe." />
      ) : (
        renderRecipe(load.detail)
      )}

      <View style={styles.footer}>
        {load.status === 'done' && savedIds ? (
          <BookmarkButton
            variant="footer"
            recipeName={load.detail.recipe.name}
            saved={savedIds.has(load.detail.recipe.id)}
            onPress={() => toggle(load.detail.recipe.id)}
          />
        ) : null}
        <PrimaryButton
          label="Return to Pantry"
          variant="outlined"
          compact
          onPress={onReturnToPantry}
          wrapperStyle={styles.footerMain}
        />
        <PrimaryButton
          label="Use Ingredients"
          compact
          hint="Returns to the Pantry and takes these amounts out of it"
          disabled={!canUseIngredients}
          onPress={() => {
            if (load.status === 'done') onUseIngredients(load.detail.recipe.id, scale);
          }}
          wrapperStyle={styles.footerMain}
        />
      </View>

      {saveFailed ? <NoticeBar message="Couldn't update your bookmark." bottom={NOTICE_ABOVE_FOOTER} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  banner: { height: 200, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blueSoft },
  bannerBack: { position: 'absolute', top: 18, left: 18 },
  // On the photo's bottom right corner, on the back button's see-through fill so it reads over any photo.
  photoCredit: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    paddingVertical: spacing.xxs,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.pill,
    overflow: 'hidden',
    backgroundColor: colors.surfaceTranslucent,
    fontFamily: fonts.semibold,
    fontSize: fontSize.caption,
    color: colors.textSecondary,
  },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: spacing.xxxl },
  content: { paddingTop: 18, paddingHorizontal: spacing.screen },
  title: {
    fontFamily: fonts.heading,
    fontSize: fontSize.detailTitle,
    lineHeight: 30,
    color: colors.text,
  },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: spacing.xs, marginTop: spacing.lg },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: fonts.regular, fontSize: fontSize.meta, color: colors.textSecondary },
  sectionTitle: {
    marginTop: spacing.xxl,
    marginBottom: spacing.sm,
    fontFamily: fonts.heading,
    fontSize: fontSize.sectionTitle,
    color: colors.text,
  },
  // The board puts the scale buttons at the right end of the Ingredients heading's row; on a narrow phone they
  // wrap under it instead of squeezing the heading.
  ingredientsHeading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
    rowGap: spacing.xs,
    marginTop: spacing.xxl,
    marginBottom: spacing.sm,
  },
  ingredientsTitle: { fontFamily: fonts.heading, fontSize: fontSize.sectionTitle, color: colors.text },
  stepsTitle: { marginTop: 22, marginBottom: 10 },
  steps: { gap: spacing.lg },
  groupHeading: {
    marginTop: spacing.md,
    fontSize: fontSize.meta,
    fontFamily: fonts.bold,
    color: colors.textSecondary,
  },
  // The mockup's steps section ends with 20px of padding, and its source section starts with 18px.
  source: { marginTop: spacing.xxl + 18 },
  sourceTitle: { marginTop: 0, marginBottom: 10 },
  linkError: { marginTop: spacing.sm, marginHorizontal: spacing.xs, fontFamily: fonts.regular, fontSize: fontSize.caption, color: colors.accent },
  similarList: { gap: spacing.lg },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  footerMain: { flex: 1 },
});
