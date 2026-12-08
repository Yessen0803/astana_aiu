import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return Response.json({ error: "Supabase is not configured." }, { status: 503 });
  const [mealResult, activityResult, restaurantResult] = await Promise.all([
    supabase.from("meal_catalog").select("id,meal_slot,name,localized_names,icon,calories_per_serving,ingredients").eq("is_active", true).order("sort_order"),
    supabase.from("activity_catalog").select("id,name,icon,duration_minutes,category").eq("is_active", true).order("sort_order"),
    supabase.from("restaurant_catalog").select("id,name,type,area,price,icon,tint,hours").eq("is_active", true).order("sort_order"),
  ]);
  if (mealResult.error || activityResult.error || restaurantResult.error) {
    return Response.json({ error: "Could not load the catalogs. Apply the catalog migration in Supabase first." }, { status: 503 });
  }
  return Response.json({
    meals: (mealResult.data || []).map((item) => ({ id: item.id, slot: item.meal_slot, name: item.name, names: item.localized_names, icon: item.icon, kcalPerServing: item.calories_per_serving, ingredients: item.ingredients })),
    activities: (activityResult.data || []).map((item) => ({ id: item.id, name: item.name, icon: item.icon, minutes: item.duration_minutes, type: item.category })),
    restaurants: (restaurantResult.data || []).map((item) => ({ id: item.id, name: item.name, type: item.type, area: item.area, price: item.price, icon: item.icon, tint: item.tint, hours: item.hours })),
  }, { headers: { "Cache-Control": "no-store" } });
}
