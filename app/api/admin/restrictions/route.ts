import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });
async function adminContext() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: fail("Supabase is not configured.", 503) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: fail("Sign in required.", 401) } as const;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { response: fail("Could not verify administrator access.") } as const;
  if (profile?.role !== "admin") return { response: fail("Administrator access required.", 403) } as const;
  return { supabase, user } as const;
}

export async function GET() {
  const access = await adminContext();
  if ("response" in access) return access.response;
  const { data, error } = await access.supabase.from("user_restrictions").select("user_id,reason,updated_at");
  if (error) return fail("Could not load account restrictions. Apply the shared-data migration first.", 503);
  return Response.json({ restrictions: data || [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const access = await adminContext();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid JSON.", 400); }
  const userId = typeof body.userId === "string" ? body.userId : "";
  const restricted = body.restricted;
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!/^[0-9a-f-]{36}$/i.test(userId) || typeof restricted !== "boolean" || reason.length > 500) return fail("Restriction details are invalid.", 400);
  if (userId === access.user.id) return fail("You cannot restrict your own account.", 400);
  if (restricted) {
    const { error } = await access.supabase.from("user_restrictions").upsert({ user_id: userId, reason, updated_by: access.user.id }, { onConflict: "user_id" });
    if (error) return fail("Could not restrict this account. Apply the shared-data migration first.", 503);
  } else {
    const { error } = await access.supabase.from("user_restrictions").delete().eq("user_id", userId);
    if (error) return fail("Could not remove the account restriction.", 500);
  }
  return Response.json({ userId, restricted }, { headers: { "Cache-Control": "private, no-store" } });
}
