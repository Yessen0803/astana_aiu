import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });
async function admin() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: fail("Database connection is not configured.", 503) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: fail("Sign in required.", 401) } as const;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role,display_name").eq("id", user.id).maybeSingle();
  if (profileError) return { response: fail("Could not verify administrator access.") } as const;
  if (profile?.role !== "admin") return { response: fail("Administrator access required.", 403) } as const;
  return { supabase, user, actor: profile.display_name } as const;
}

export async function GET() {
  const access = await admin();
  if ("response" in access) return access.response;
  const [settingsResult, auditResult] = await Promise.all([
    access.supabase.from("admin_settings").select("settings,updated_at").eq("setting_key", "global").maybeSingle(),
    access.supabase.from("admin_audit_logs").select("id,action,actor_name,details,created_at").order("created_at", { ascending: false }).limit(200),
  ]);
  if (settingsResult.error || auditResult.error) return fail("Run the admin-persistence migration, then retry.", 503);
  return Response.json({ settings: settingsResult.data?.settings || null, audit: (auditResult.data || []).map((row) => ({ id: row.id, action: row.action, actor: row.actor_name, details: row.details, createdAt: row.created_at })) }, { headers: { "Cache-Control": "private, no-store" } });
}


export async function PUT(request: Request) {
  const access = await admin();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid JSON.", 400); }
  const stepGoal = Number(body.stepGoal), waterGoal = Number(body.waterGoal);
  if (!Number.isInteger(stepGoal) || stepGoal < 1000 || stepGoal > 50000 || !Number.isInteger(waterGoal) || waterGoal < 500 || waterGoal > 6000 || typeof body.communityEnabled !== "boolean") return fail("Settings are invalid.", 400);
  const settings = { stepGoal, waterGoal, communityEnabled: body.communityEnabled };
  const { error } = await access.supabase.from("admin_settings").upsert({ setting_key: "global", settings, updated_by: access.user.id }, { onConflict: "setting_key" });
  if (error) return fail("Could not save admin settings. Run the admin-persistence migration first.", 503);
  return Response.json({ settings }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await admin();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid JSON.", 400); }
  const action = typeof body.action === "string" ? body.action.trim() : "";
  if (!action || action.length > 160) return fail("Audit action is invalid.", 400);
  const details = body.details && typeof body.details === "object" && !Array.isArray(body.details) ? body.details : {};
  if (JSON.stringify(details).length > 4000) return fail("Audit details are too large.", 400);
  const { data, error } = await access.supabase.from("admin_audit_logs").insert({ admin_id: access.user.id, actor_name: access.actor, action, details }).select("id,action,actor_name,details,created_at").single();
  if (error) return fail("Could not save audit entry. Run the admin-persistence migration first.", 503);
  return Response.json({ entry: { id: data.id, action: data.action, actor: data.actor_name, details: data.details, createdAt: data.created_at } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}
