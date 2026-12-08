"use client";
/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useMemo, useState } from "react";
import CategoryFilters from "@/components/CategoryFilters";
import AppIcon from "@/components/AppIcon";
import RequestCard from "@/components/RequestCard";
import RequestComposer from "@/components/RequestComposer";
import { mealSlots, type MealPlan, type MealSlot, type MonthPlan, type Recipe } from "@/data/requests";
import { readChecked, readPlan, writeChecked, writePlan } from "@/lib/storage";
import { t, type Locale } from "@/lib/healthflow";
import { useWellnessPreferences } from "@/lib/wellness-preferences";
import { patchUserSettings } from "@/lib/user-settings";

const animalIngredients = ["тауық", "сиыр", "ет", "албырт", "лосось", "судак", "тунец", "балық", "күркетауық", "фарш", "индейка", "говядина", "курица", "рыба"];
const dairyIngredients = ["сүт", "сүзбе", "йогурт", "айран", "кефир", "ірімшік", "сыр", "молоко", "творог", "milk", "yogurt"];
const allergenGroups = [
  ["milk", "молоко", "сүт", "лактоза", "lactose", "dairy"],
  ["egg", "eggs", "яйцо", "яйца", "жұмыртқа"],
  ["peanut", "peanuts", "арахис", "жаңғақ", "орех", "nuts"],
  ["gluten", "wheat", "бидай", "пшеница", "глютен"],
  ["fish", "рыба", "балық", "salmon", "лосось", "албырт", "тунец", "судак"],
  ["soy", "соя"],
];
function normalizeFoodText(value: string) { return value.normalize("NFKC").toLocaleLowerCase().trim(); }
function recipeMatchesPreferences(recipe: Recipe, preferences: ReturnType<typeof useWellnessPreferences>) {
  const ingredients = normalizeFoodText(`${recipe.name} ${recipe.ingredients.map((item) => item.name).join(" ")}`);
  if (preferences.vegetarian && animalIngredients.some((item) => ingredients.includes(item))) return false;
  if (preferences.lactoseFree && dairyIngredients.some((item) => ingredients.includes(item))) return false;
  const allergies = preferences.allergies.split(/[,;\n]+/).map(normalizeFoodText).filter(Boolean);
  return !allergies.some((allergen) => {
    const group = allergenGroups.find((items) => items.some((item) => normalizeFoodText(item) === allergen));
    return (group || [allergen]).some((item) => ingredients.includes(normalizeFoodText(item)));
  });
}

export default function Board({ locale, recipes, onMealPlanned, onPlanChange }: { locale: Locale; recipes: Recipe[]; onMealPlanned?: (meal: { name: string; slot: MealSlot; day: number; month: string }) => void; onPlanChange?: (plan: { date: string; slot: MealSlot; meal?: MealPlan }) => void }) {
  const wellness = useWellnessPreferences();
  const [month, setMonth] = useState("2026-10");
  const [day, setDay] = useState(1);
  const [plans, setPlans] = useState<MonthPlan>({});
  const [checked, setChecked] = useState<string[]>([]);
  const [calorieGoal, setCalorieGoal] = useState(2000);
  const [eatenMeals, setEatenMeals] = useState<Record<string, { id: string; calories: number }>>({});
  const [mealEntriesConnected, setMealEntriesConnected] = useState(false);
  const [mealEntryMessage, setMealEntryMessage] = useState("");
  const availableRecipes = recipes.filter((recipe) => recipeMatchesPreferences(recipe, wellness));
  const foodRulesActive = wellness.vegetarian || wellness.lactoseFree || Boolean(wellness.allergies.trim());
  const slotRecipeCount = recipes.filter((recipe) => recipe.slot).length;
  const hiddenRecipeCount = slotRecipeCount - availableRecipes.filter((recipe) => recipe.slot).length;
  const foodRuleLabels = [wellness.vegetarian ? (locale === "kk" ? "вегетариандық" : locale === "ru" ? "вегетарианское" : "vegetarian") : "", wellness.lactoseFree ? (locale === "kk" ? "лактозасыз" : locale === "ru" ? "без лактозы" : "lactose-free") : "", wellness.allergies.trim() ? (locale === "kk" ? "аллергия тізімі" : locale === "ru" ? "список аллергенов" : "allergy list") : ""].filter(Boolean).join(", ");
  useEffect(() => { const now = new Date(); const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; setMonth(current); setDay(now.getDate()); setPlans(readPlan(current)); setChecked(readChecked(current)); const restoreGoal = () => { const savedGoal = Number(localStorage.getItem("as-menu:kcal-target")); if (Number.isInteger(savedGoal) && savedGoal >= 500 && savedGoal <= 6000) setCalorieGoal(savedGoal); setChecked(readChecked(current)); }; restoreGoal(); window.addEventListener("hf:user-settings-loaded", restoreGoal); return () => window.removeEventListener("hf:user-settings-loaded", restoreGoal); }, []);
  useEffect(() => {
    if (!recipes.length) return;
    let cancelled = false;
    void fetch(`/api/meal-plan?month=${encodeURIComponent(month)}`, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json() as { meals?: Array<{ plan_date: string; meal_slot: MealSlot; recipe_id: string; servings: number }> };
      if (cancelled) return;
      const local = readPlan(month);
      const remote: MonthPlan = {};
      for (const item of result.meals || []) {
        const date = new Date(`${item.plan_date}T00:00:00`);
        if (!Number.isFinite(date.getTime()) || !mealSlots.some((slot) => slot.id === item.meal_slot) || !recipes.some((recipe) => recipe.id === item.recipe_id)) continue;
        const dayKey = String(date.getDate());
        remote[dayKey] = { ...(remote[dayKey] || {}), [item.meal_slot]: { recipeId: item.recipe_id, servings: item.servings } };
      }
      const merged: MonthPlan = { ...local };
      for (const [dayKey, meals] of Object.entries(remote)) merged[dayKey] = { ...(merged[dayKey] || {}), ...meals };
      setPlans(merged);
      writePlan(month, merged);
      for (const [dayKey, meals] of Object.entries(local)) {
        for (const slot of mealSlots) {
          const meal = meals[slot.id];
          if (meal && !remote[dayKey]?.[slot.id]) onPlanChange?.({ date: `${month}-${String(dayKey).padStart(2, "0")}`, slot: slot.id, meal });
        }
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [month, onPlanChange, recipes]);
  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/meals?month=${encodeURIComponent(month)}`, { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json() as { meals?: Array<{ id: string; client_id: string; calories: number }> };
      if (cancelled) return;
      const entries = Object.fromEntries((result.meals || []).map((item) => [item.client_id, { id: item.id, calories: item.calories }]));
      setEatenMeals(entries); setMealEntriesConnected(true);
      try { localStorage.setItem(`as-menu:eaten:${month}`, JSON.stringify(entries)); } catch {}
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [month]);
  function changeMonth(value: string) { setMonth(value); setDay(1); setPlans(readPlan(value)); setChecked(readChecked(value)); }
  function setMeal(slot: MealSlot, meal?: MealPlan) {
    const previousMealId = plans[String(day)]?.[slot]?.recipeId;
    if (meal && meal.recipeId !== previousMealId) {
      const recipe = recipes.find((item) => item.id === meal.recipeId);
      if (recipe) onMealPlanned?.({ name: recipe.names?.[locale] ?? t(locale, recipe.name), slot, day, month });
    }
    setPlans((current) => {
      const next = { ...current };
      const dayPlan = { ...(next[String(day)] || {}) };
      if (meal) dayPlan[slot] = meal;
      else delete dayPlan[slot];
      if (Object.keys(dayPlan).length) next[String(day)] = dayPlan;
      else delete next[String(day)];
      writePlan(month, next);
      return next;
    });
    onPlanChange?.({ date: `${month}-${String(day).padStart(2, "0")}`, slot, meal });
  }
  async function toggleEaten(slot: MealSlot, plan: MealPlan, recipe: Recipe) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    const clientId = `${date}:${slot}:${plan.recipeId}`;
    const current = eatenMeals[clientId];
    if (current) {
      if (mealEntriesConnected && /^[0-9a-f-]{36}$/i.test(current.id)) {
        try { const response = await fetch(`/api/meals?id=${encodeURIComponent(current.id)}`, { method: "DELETE" }); if (!response.ok) throw new Error("Meal delete failed"); }
        catch { setMealEntryMessage(locale === "kk" ? "Тағам жазбасын өшіру мүмкін болмады." : locale === "ru" ? "Не удалось удалить запись о блюде." : "Could not remove meal entry."); return; }
      }
      setEatenMeals((items) => { const next = { ...items }; delete next[clientId]; try { localStorage.setItem(`as-menu:eaten:${month}`, JSON.stringify(next)); } catch {} return next; });
      setMealEntryMessage(""); return;
    }
    const calories = recipe.kcalPerServing * plan.servings;
    let entry = { id: `local-${clientId}`, calories };
    if (mealEntriesConnected) {
      try {
        const response = await fetch("/api/meals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_meal_id: clientId, meal_date: date, meal_slot: slot, meal_name: recipe.names?.[locale] || recipe.name, portion_grams: null, calories }) });
        if (!response.ok) throw new Error("Meal save failed");
        const result = await response.json() as { meal?: { id: string; calories: number } };
        if (result.meal) entry = result.meal;
      } catch { setMealEntryMessage(locale === "kk" ? "Тағам осы құрылғыда белгіленді, бірақ Supabase-қа сақталмады." : locale === "ru" ? "Блюдо отмечено на устройстве, но не сохранено в Supabase." : "Meal marked on this device but not saved to Supabase."); }
    }
    setEatenMeals((items) => { const next = { ...items, [clientId]: entry }; try { localStorage.setItem(`as-menu:eaten:${month}`, JSON.stringify(next)); } catch {} return next; });
  }
  const groceries = useMemo(() => {
    const amounts = new Map<string, { name: string; unit: string; amount: number }>();
    Object.values(plans).forEach((dayPlan) => mealSlots.forEach(({ id: slot }) => {
      const plan = dayPlan[slot];
      const recipe = recipes.find((item) => item.id === plan?.recipeId);
      if (!recipe || !plan) return;
      recipe.ingredients.forEach((ingredient) => { const id = `${ingredient.name.toLocaleLowerCase("kk")}|${ingredient.unit}`; const item = amounts.get(id) ?? { name: ingredient.name, unit: ingredient.unit, amount: 0 }; item.amount += ingredient.amount * plan.servings / 4; amounts.set(id, item); });
    }));
    return [...amounts.entries()].map(([id, item]) => ({ id, ...item })).sort((a, b) => a.name.localeCompare(b.name, "kk"));
  }, [plans]);
  function toggleGrocery(id: string) { setChecked((current) => { const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]; writeChecked(month, next); return next; }); }
  function formatAmount(amount: number, unit: string) {
    const clean = Math.round(amount * 10) / 10;
    const grams = locale === "en" ? "g" : "г", kilograms = "кг", milliliters = locale === "en" ? "ml" : "мл", liters = locale === "en" ? "l" : "л";
    if (unit === "г" && clean >= 1000) return `${Math.round(clean / 100) / 10} ${kilograms}`;
    if (unit === "мл" && clean >= 1000) return `${Math.round(clean / 100) / 10} ${liters}`;
    const unitText = unit === "г" ? grams : unit === "мл" ? milliliters : unit === "дана" ? locale === "kk" ? "дана" : locale === "ru" ? "шт." : "pcs" : unit === "қаптама" ? locale === "kk" ? "қаптама" : locale === "ru" ? "уп." : "pack" : unit;
    return `${clean} ${unitText}`;
  }
  const plannedMeals = Object.values(plans).reduce((total, dayPlan) => total + mealSlots.filter(({ id: slot }) => dayPlan[slot]).length, 0);
  const selectedEatenCalories = mealSlots.reduce((total, slot) => { const plan = plans[String(day)]?.[slot.id]; if (!plan) return total; const logged = eatenMeals[`${month}-${String(day).padStart(2, "0")}:${slot.id}:${plan.recipeId}`]; return total + (logged?.calories || 0); }, 0);
  const selectedKcal = mealSlots.reduce((total, slot) => { const plan = plans[String(day)]?.[slot.id]; const recipe = recipes.find((item) => item.id === plan?.recipeId); return total + (recipe ? recipe.kcalPerServing * (plan?.servings || 1) : 0); }, 0);
  const plannedKcal = Object.values(plans).reduce((total, dayPlan) => total + mealSlots.reduce((dayTotal, slot) => { const plan = dayPlan[slot.id]; const recipe = recipes.find((item) => item.id === plan?.recipeId); return dayTotal + (recipe ? recipe.kcalPerServing * (plan?.servings || 1) : 0); }, 0), 0);
  function changeCalorieGoal(value: number) { const clean = Math.max(500, Math.min(6000, Math.round(value || 0))); setCalorieGoal(clean); try { localStorage.setItem("as-menu:kcal-target", String(clean)); } catch {} void patchUserSettings({ calorieGoal: clean }).catch(() => window.dispatchEvent(new Event("hf:cloud-sync-failed"))); }
  const checkedCount = groceries.filter((item) => checked.includes(item.id)).length;
  const plannedText = locale === "kk" ? `${plannedMeals} ас жоспарланған` : locale === "ru" ? `Запланировано приёмов пищи: ${plannedMeals}` : `${plannedMeals} meals planned`;
  const checkedText = locale === "kk" ? "алынды" : locale === "ru" ? "куплено" : "purchased";
  return <section className="planner"><div className="section-heading"><div><span className="eyebrow">{t(locale,"One month, one plan")}</span><h1>{t(locale,"Monthly meal menu")}</h1><p>{t(locale,"Plan your daily meals. Your shopping list is calculated automatically.")}</p></div><div className="month-badge"><AppIcon name="food"/> {t(locale,"Plan a month")}</div></div>
    <CategoryFilters month={month} locale={locale} onChange={changeMonth} />
    <div className="overview"><div className="overview-icon"><AppIcon name="bowl"/></div><div><strong>{plannedText}</strong><span>{t(locale,"The shopping list updates when you add a meal.")}</span></div><div className="overview-dots"><i/><i/><i/><i/><i/></div></div>
    <section className="calorie-summary"><div><span className="eyebrow">{t(locale,"Selected day calories")}</span><strong>{selectedKcal.toLocaleString()} <small>kcal</small></strong><p>{selectedKcal > calorieGoal ? t(locale,"Above your daily target") : t(locale,"Planned calories for this day")}</p><small>{locale === "kk" ? `Желінгені белгіленді: ${selectedEatenCalories} ккал` : locale === "ru" ? `Отмечено съеденным: ${selectedEatenCalories} ккал` : `Logged as eaten: ${selectedEatenCalories} kcal`}</small></div><div className="calorie-meter"><span><i style={{ width: `${Math.min(100, selectedKcal / calorieGoal * 100)}%` }}/></span><small>{selectedKcal.toLocaleString()} / {calorieGoal.toLocaleString()} kcal · {t(locale,"Month total")}: {plannedKcal.toLocaleString()} kcal</small></div><label>{t(locale,"Daily calorie target")}<input type="number" min={500} max={6000} step={50} value={calorieGoal} onChange={(event) => changeCalorieGoal(Number(event.target.value))}/></label></section>
    {mealEntryMessage && <p className="inline-message" role="status">{mealEntryMessage}</p>}
    {!recipes.length && <p className="inline-message" role="status">{locale === "kk" ? "Тағамдар каталогы Supabase-тан жүктелмеді. Supabase-та каталог миграциясын іске қос." : locale === "ru" ? "Каталог блюд не загрузился из Supabase. Примени миграцию каталога в Supabase." : "The meal catalog did not load from Supabase. Apply the catalog migration in Supabase."}</p>}
    {foodRulesActive && <p className="inline-message wellness-filter-note" role="status">{locale === "kk" ? `Таңдауыңа сай мәзір сүзгісі қосылды: ${foodRuleLabels}. ${hiddenRecipeCount} тағам таңдаудан жасырылды.` : locale === "ru" ? `Фильтр меню по твоим настройкам включён: ${foodRuleLabels}. Скрыто блюд: ${hiddenRecipeCount}.` : `Meal options are filtered by: ${foodRuleLabels}. Hidden meals: ${hiddenRecipeCount}.`} {wellness.allergies.trim() && (locale === "kk" ? "Құрам тізімі толық болмауы мүмкін — аллергия болса, өнім қаптамасын да тексер." : locale === "ru" ? "Список ингредиентов может быть неполным — при аллергии проверяй упаковку продукта." : "Ingredient lists may be incomplete; check product packaging if you have an allergy.")}</p>}
    <div className="planner-layout"><div className="left-column"><section className="calendar-panel"><div className="panel-title"><div><span className="eyebrow">{t(locale,"Calendar")}</span><h2>{t(locale,"Daily menu")}</h2></div><span className="calendar-hint">{t(locale,"Choose a day and select a meal")}</span></div><RequestCard month={month} locale={locale} plans={plans} recipes={recipes} selected={day} onSelect={setDay} /><div className="legend"><span><i className="legend-selected"/> {t(locale,"Selected day")}</span><span><i className="legend-planned"/> {t(locale,"Meal planned")}</span></div></section>{mealSlots.map((slot) => { const plan = plans[String(day)]?.[slot.id]; const recipe = recipes.find((item) => item.id === plan?.recipeId); const clientId = plan ? `${month}-${String(day).padStart(2, "0")}:${slot.id}:${plan.recipeId}` : ""; const eaten = clientId ? eatenMeals[clientId] : undefined; return <div key={slot.id}><RequestComposer locale={locale} day={day} slot={slot} plan={plan} recipes={recipes} availableRecipes={availableRecipes} onChange={(meal) => setMeal(slot.id, meal)} onRemove={() => setMeal(slot.id)} />{plan && recipe && <div className="planned-row meal-eaten-row"><span><AppIcon name="bowl"/></span><b>{recipe.names?.[locale] || t(locale,recipe.name)} · {recipe.kcalPerServing * plan.servings} kcal</b><button className={`button ${eaten ? "secondary" : "primary"} small`} type="button" onClick={() => void toggleEaten(slot.id, plan, recipe)}>{eaten ? (locale === "kk" ? "Желінбеген деп белгіле" : locale === "ru" ? "Снять отметку" : "Undo eaten") : (locale === "kk" ? "Желінгенін белгіле" : locale === "ru" ? "Отметить съеденным" : "Mark as eaten")}</button></div>}</div>; })}</div>
    <aside className="grocery-panel"><div className="panel-title"><div><span className="eyebrow">{t(locale,"Monthly list")}</span><h2>{t(locale,"Shopping list")}</h2></div><span className="list-icon"><AppIcon name="shopping"/></span></div><p className="grocery-sub">{t(locale,"For all planned meals")}</p>{groceries.length ? <><div className="grocery-progress"><span>{checkedCount} / {groceries.length} {checkedText}</span><div><i style={{ width: `${groceries.length ? Math.min(100, checkedCount / groceries.length * 100) : 0}%` }}/></div></div><ul className="grocery-list">{groceries.map((item) => <li key={item.id} className={checked.includes(item.id) ? "bought" : ""}><label><input type="checkbox" checked={checked.includes(item.id)} onChange={() => toggleGrocery(item.id)} /><span>{t(locale,item.name)}</span></label><b>{formatAmount(item.amount, item.unit)}</b></li>)}</ul><p className="grocery-note"><AppIcon name="check"/> {t(locale,"Same ingredients are combined into total amounts.")}</p></> : <div className="grocery-empty"><span><AppIcon name="shopping"/></span><strong>{t(locale,"Your list is empty")}</strong><p>{t(locale,"Choose a day and plan a meal to see its ingredients here.")}</p></div>}</aside></div>
    <p className="storage-note"><AppIcon name="lock"/> {locale === "kk" ? "Мәзір осы құрылғыда сақталады және Supabase аккаунтына кіргенде синхрондалады." : locale === "ru" ? "Меню сохраняется на устройстве и синхронизируется с Supabase после входа в аккаунт." : "The menu is saved on this device and syncs with Supabase when signed in."}</p>
  </section>;
}

