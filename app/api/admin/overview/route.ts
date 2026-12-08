import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return fail("Database connection is not configured.", 503);
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return fail("Sign in required.", 401);
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return fail("Could not verify administrator access.");
  if (profile?.role !== "admin") return fail("Administrator access required.", 403);
  const { data, error } = await supabase.rpc("admin_dashboard_stats");
  if (error) return fail("Could not load database statistics. Apply the dashboard statistics migration first.", 503);
  return Response.json({ stats: data }, { headers: { "Cache-Control": "private, no-store" } });
}
