import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });

async function getAdmin() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: fail("Database connection is not configured.", 503) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: fail("Sign in required.", 401) } as const;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { response: fail("Could not verify administrator access.") } as const;
  if (profile?.role !== "admin") return { response: fail("Administrator access required.", 403) } as const;
  return { supabase } as const;
}

type MealInput = { id?: string; slot?: string; nameKk?: string; nameRu?: string; nameEn?: string; calories?: number };
function parseMeal(value: unknown): MealInput | null {
  if (!value || typeof value !== "object") return null;
  const data = value as MealInput;
  if (!["breakfast", "lunch", "dinner"].includes(data.slot || "")) return null;
  const names = [data.nameKk, data.nameRu, data.nameEn];
  if (!names.every((name) => name === undefined || (typeof name === "string" && name.trim().length <= 160))) return null;
  if (!names.some((name) => typeof name === "string" && name.trim().length > 0)) return null;
  if (!Number.isInteger(data.calories) || Number(data.calories) < 0 || Number(data.calories) > 10000) return null;
  if (data.id !== undefined && (typeof data.id !== "string" || !data.id || data.id.length > 120)) return null;
  const fallback = names.find((name) => typeof name === "string" && name.trim())!.trim();
  return { ...data, nameKk: data.nameKk?.trim() || fallback, nameRu: data.nameRu?.trim() || fallback, nameEn: data.nameEn?.trim() || fallback };
}

export async function GET() {
  const access = await getAdmin();
  if ("response" in access) return access.response;
  const { data, error } = await access.supabase.from("meal_catalog").select("id,meal_slot,name,localized_names,icon,calories_per_serving,is_active,sort_order").order("sort_order").order("name");
  if (error) return fail("Could not load meal catalog.");
  return Response.json({ meals: data || [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await getAdmin();
  if ("response" in access) return access.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Invalid request body.", 400); }
  const meal = parseMeal(body);
  if (!meal) return fail("Enter a meal type, a name in at least one language, and calories from 0 to 10000.", 400);
  const { data: last } = await access.supabase.from("meal_catalog").select("sort_order").order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await access.supabase.from("meal_catalog").insert({
    id: `custom-${crypto.randomUUID()}`, meal_slot: meal.slot, name: meal.nameKk!.trim(),
    localized_names: { kk: meal.nameKk!.trim(), ru: meal.nameRu!.trim(), en: meal.nameEn!.trim() },
    icon: "bowl", calories_per_serving: meal.calories, ingredients: [], sort_order: (last?.sort_order ?? 0) + 1, is_active: true,
  }).select("id,meal_slot,name,localized_names,icon,calories_per_serving,is_active,sort_order").single();
  if (error) return fail(`Could not add meal: ${error.message}`);
  return Response.json({ meal: data }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const access = await getAdmin();
  if ("response" in access) return access.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Invalid request body.", 400); }
  const meal = parseMeal(body);
  if (!meal?.id) return fail("A meal ID and valid meal details are required.", 400);
  const { data, error } = await access.supabase.from("meal_catalog").update({
    meal_slot: meal.slot, name: meal.nameKk!.trim(),
    localized_names: { kk: meal.nameKk!.trim(), ru: meal.nameRu!.trim(), en: meal.nameEn!.trim() },
    calories_per_serving: meal.calories, updated_at: new Date().toISOString(),
  }).eq("id", meal.id).select("id,meal_slot,name,localized_names,icon,calories_per_serving,is_active,sort_order").maybeSingle();
  if (error) return fail(`Could not save meal changes: ${error.message}`);
  if (!data) return fail("Meal not found.", 404);
  return Response.json({ meal: data }, { headers: { "Cache-Control": "private, no-store" } });
}
