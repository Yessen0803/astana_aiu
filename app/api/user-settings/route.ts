import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });
const validKeys = new Set(["habits", "wellness", "calorieGoal", "mapCity", "mapVisited", "mapFavorites", "checkedGroceries", "locale", "theme", "assistantMessages"]);

function validPatch(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const patch = value as Record<string, unknown>;
  if (!Object.keys(patch).length || Object.keys(patch).some((key) => !validKeys.has(key))) return false;
  if ("habits" in patch && (!Array.isArray(patch.habits) || patch.habits.length > 30 || patch.habits.some((item) => !item || typeof item !== "object" || typeof item.id !== "string" || item.id.length > 80 || typeof item.title !== "string" || !item.title.trim() || item.title.length > 80 || typeof item.icon !== "string" || item.icon.length > 40))) return false;
  if ("wellness" in patch) {
    const value = patch.wellness;
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const wellness = value as Record<string, unknown>;
    if (!Array.isArray(wellness.goals) || wellness.goals.length > 10 || wellness.goals.some((item) => typeof item !== "string" || item.length > 80) || !["light", "moderate", "active"].includes(String(wellness.activityLevel)) || typeof wellness.vegetarian !== "boolean" || typeof wellness.lactoseFree !== "boolean" || typeof wellness.allergies !== "string" || wellness.allergies.length > 300) return false;
  }
  if ("calorieGoal" in patch && (!Number.isInteger(patch.calorieGoal) || Number(patch.calorieGoal) < 500 || Number(patch.calorieGoal) > 6000)) return false;
  if ("locale" in patch && !["kk", "ru", "en"].includes(String(patch.locale))) return false;
  if ("theme" in patch && !["light", "dark"].includes(String(patch.theme))) return false;
  if ("assistantMessages" in patch && (!Array.isArray(patch.assistantMessages) || patch.assistantMessages.length > 30 || patch.assistantMessages.some((item) => !item || typeof item !== "object" || typeof item.id !== "string" || item.id.length > 80 || !["user", "bot"].includes(String(item.role)) || typeof item.text !== "string" || !item.text.trim() || item.text.length > 1000))) return false;
  if ("mapCity" in patch && !["astana", "almaty", "shymkent", "karaganda"].includes(String(patch.mapCity))) return false;
  for (const key of ["mapVisited", "mapFavorites"] as const) {
    if (key in patch && (!Array.isArray(patch[key]) || patch[key].length > 100 || patch[key].some((item) => typeof item !== "string" || !/^[a-z0-9-]{1,80}$/i.test(item)))) return false;
  }
  if ("checkedGroceries" in patch) {
    const value = patch.checkedGroceries;
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 24 || Object.values(value).some((items) => !Array.isArray(items) || items.length > 300 || items.some((item) => typeof item !== "string" || item.length > 120))) return false;
  }
  return JSON.stringify(patch).length <= 20000;
}

async function currentUser() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: fail("Supabase is not configured.", 503) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: fail("Sign in required to sync personal settings.", 401) } as const;
  return { supabase, user } as const;
}

export async function GET() {
  const access = await currentUser();
  if ("response" in access) return access.response;
  const { data, error } = await access.supabase.from("user_settings").select("settings,updated_at").eq("user_id", access.user.id).maybeSingle();
  if (error) return fail("Could not load personal settings. Apply the user-settings migration first.", 503);
  return Response.json({ settings: data?.settings || {}, updatedAt: data?.updated_at || null }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request) {
  const access = await currentUser();
  if ("response" in access) return access.response;
  let body: unknown;
  try { body = await request.json(); } catch { return fail("Invalid JSON.", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body) || !validPatch((body as { patch?: unknown }).patch)) return fail("Personal settings are invalid.", 400);
  const { data, error } = await access.supabase.rpc("save_healthflow_user_settings", { p_patch: (body as { patch: Record<string, unknown> }).patch });
  if (error) return fail(error.code === "PGRST202" ? "Apply the user-settings migration first." : "Could not save personal settings.", error.code === "42501" ? 403 : error.code === "PGRST202" ? 503 : 500);
  return Response.json({ settings: data }, { headers: { "Cache-Control": "private, no-store" } });
}
