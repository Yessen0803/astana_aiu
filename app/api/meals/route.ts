import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const slots = ["breakfast", "lunch", "dinner", "snack"];
async function current() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: fail("Database connection is not configured.", 503) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: fail("Sign in required.", 401) } as const;
  return { supabase, user } as const;
}

export async function GET(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  const month = new URL(request.url).searchParams.get("month") || "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail("A valid month is required.", 400);
  const from = `${month}-01`, next = new Date(`${from}T00:00:00.000Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const { data, error } = await access.supabase.from("meal_entries")
    .select("id,client_id,meal_date,meal_slot,meal_name,portion_grams,calories,created_at")
    .eq("user_id", access.user.id).gte("meal_date", from).lt("meal_date", next.toISOString().slice(0, 10)).order("meal_date");
  if (error) return fail("Could not load meal entries. Run the meal-persistence migration first.", 503);
  return Response.json({ meals: data || [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid JSON.", 400); }
  const date = body.meal_date, slot = body.meal_slot, name = typeof body.meal_name === "string" ? body.meal_name.trim() : "", clientId = typeof body.client_meal_id === "string" ? body.client_meal_id.trim() : "";
  const grams = body.portion_grams === null || body.portion_grams === undefined ? null : Number(body.portion_grams);
  const calories = Number(body.calories);
  if (!validDate(date) || typeof slot !== "string" || !slots.includes(slot) || !name || name.length > 160 || !clientId || clientId.length > 160 || (grams !== null && (!Number.isInteger(grams) || grams < 1 || grams > 5000)) || !Number.isInteger(calories) || calories < 0 || calories > 10000) return fail("Meal entry fields are invalid.", 400);
  const { data, error } = await access.supabase.from("meal_entries").upsert({ user_id: access.user.id, client_id: clientId, meal_date: date, meal_slot: slot, meal_name: name, portion_grams: grams, calories }, { onConflict: "user_id,client_id" }).select("id,client_id,meal_date,meal_slot,meal_name,portion_grams,calories,created_at").single();
  if (error) return fail("Could not save meal. Run the meal-persistence migration first.", 503);
  return Response.json({ meal: data }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Meal entry ID is invalid.", 400);
  const { data, error } = await access.supabase.from("meal_entries").delete().eq("id", id).eq("user_id", access.user.id).select("id").maybeSingle();
  if (error) return fail("Could not remove meal entry.");
  if (!data) return fail("Meal entry was not found.", 404);
  return Response.json({ removed: true }, { headers: { "Cache-Control": "private, no-store" } });
}
