import { createSupabaseServerClient } from "@/lib/supabase/server";

async function admin() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: Response.json({ error: "Database connection is not configured." }, { status: 503 }) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: Response.json({ error: "Sign in required." }, { status: 401 }) } as const;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { response: Response.json({ error: "Could not verify administrator access." }, { status: 500 }) } as const;
  if (profile?.role !== "admin") return { response: Response.json({ error: "Administrator access required." }, { status: 403 }) } as const;
  return { supabase } as const;
}
const reasonLabels: Record<string, string> = { spam: "Spam or advertising", harassment: "Harassment or hate", misinformation: "False information", inappropriate: "Inappropriate content", other: "Other" };

export async function GET() {
  const access = await admin();
  if ("response" in access) return access.response;
  const { data: reports, error } = await access.supabase.from("post_reports").select("id,post_id,reporter_id,reason,details,created_at,status").eq("status", "open").order("created_at", { ascending: false }).limit(500);
  if (error) return Response.json({ error: "Could not load reports." }, { status: 500 });
  const postIds = [...new Set((reports || []).map((item) => item.post_id))];
  const reporterIds = [...new Set((reports || []).map((item) => item.reporter_id))];
  const [postsResult, reportersResult] = await Promise.all([
    postIds.length ? access.supabase.from("community_posts").select("id,author_id,caption").in("id", postIds) : Promise.resolve({ data: [], error: null }),
    reporterIds.length ? access.supabase.from("profiles").select("id,display_name").in("id", reporterIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (postsResult.error || reportersResult.error) return Response.json({ error: "Could not load report details." }, { status: 500 });
  const postMap = new Map((postsResult.data || []).map((post) => [post.id, post]));
  const nameMap = new Map((reportersResult.data || []).map((profile) => [profile.id, profile.display_name]));
  const authorIds = [...new Set([...postMap.values()].map((post) => post.author_id))];
  const authorsResult = authorIds.length ? await access.supabase.from("profiles").select("id,display_name").in("id", authorIds) : { data: [] as { id: string; display_name: string }[], error: null };
  if (authorsResult.error) return Response.json({ error: "Could not load post author details." }, { status: 500 });
  const authors = authorsResult.data;
  const authorMap = new Map((authors || []).map((profile) => [profile.id, profile.display_name]));
  return Response.json({ reports: (reports || []).map((item) => { const post = postMap.get(item.post_id); return { id: item.id, postId: item.post_id, postAuthor: post ? authorMap.get(post.author_id) || "HealthFlow member" : "Deleted post", reporter: nameMap.get(item.reporter_id) || "HealthFlow member", reason: reasonLabels[item.reason] || item.reason, details: item.details, createdAt: item.created_at, caption: post?.caption || "" }; }) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const access = await admin();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || body.status !== "dismissed") return Response.json({ error: "Report update is invalid." }, { status: 400 });
  const { data, error } = await access.supabase.from("post_reports").update({ status: "dismissed", resolved_at: new Date().toISOString() }).eq("id", body.id).eq("status", "open").select("id").maybeSingle();
  if (error) return Response.json({ error: "Could not resolve report." }, { status: 500 });
  if (!data) return Response.json({ error: "Report was not found." }, { status: 404 });
  return Response.json({ resolved: true }, { headers: { "Cache-Control": "private, no-store" } });
}
