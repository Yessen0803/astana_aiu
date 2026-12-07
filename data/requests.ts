export type Ingredient = { name: string; amount: number; unit: "г" | "мл" | "дана" | "қаптама" };
export type MealSlot = "breakfast" | "lunch" | "dinner";
export type Recipe = { id: string; name: string; icon: string; kcalPerServing: number; ingredients: Ingredient[]; slot?: MealSlot; names?: Partial<Record<"kk" | "ru" | "en", string>> };
export type MealPlan = { recipeId: string; servings: number };
export type DayPlan = Partial<Record<MealSlot, MealPlan>>;
export type MonthPlan = Record<string, DayPlan>;

export const mealSlots: { id: MealSlot; label: string; icon: string }[] = [
  { id: "breakfast", label: "Breakfast", icon: "sun" },
  { id: "lunch", label: "Lunch", icon: "sun" },
  { id: "dinner", label: "Dinner", icon: "moon" },
];
