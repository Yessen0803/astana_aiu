import { createSupabaseServerClient } from "@/lib/supabase/server";

const fail = (message: string, status = 500) => Response.json({ error: message }, { status });
function searchVariants(value: string) {
  const safe = value.toLocaleLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").trim();
  const latinToCyrillic: Record<string, string> = { a: "а", b: "б", c: "к", d: "д", e: "е", f: "ф", g: "г", h: "х", i: "и", j: "дж", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п", q: "к", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", x: "кс", y: "ы", z: "з" };
  const transliterated = safe.replace(/shch|zh|kh|ch|sh|ts|yu|ya|yo|[a-z]/g, (part) => ({ shch: "щ", zh: "ж", kh: "х", ch: "ч", sh: "ш", ts: "ц", yu: "ю", ya: "я", yo: "ё" }[part] || latinToCyrillic[part] || part));
  const variants = new Set([safe, transliterated]);
  if (safe.startsWith("adil")) variants.add(`әділ${transliterated.slice(4)}`);
  return [...variants].filter(Boolean);
}
async function current() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: fail("Database connection is not configured.", 503) } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: fail("Sign in required.", 401) } as const;
  return { supabase, user } as const;
}
const toFriend = (profile: { id: string; display_name: string; city: string; bio: string; instagram: string; tiktok: string; avatar_data?: string | null }, status: string, incoming: boolean) => ({
  id: profile.id, name: profile.display_name, city: profile.city, bio: profile.bio,
  instagram: profile.instagram || undefined, tiktok: profile.tiktok || undefined, avatar: profile.avatar_data || undefined,
  sessions: 0, points: 0, color: "#b8c4e8", connectionStatus: status, incoming,
});

export async function GET(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  const searchParams = new URL(request.url).searchParams;
  const query = searchParams.get("q")?.trim() || "";
  const directory = searchParams.get("directory") === "true";
  if (query || directory) {
    if (query.length > 60) return fail("Search text is too long.", 400);
    const variants = searchVariants(query);
    let profilesQuery = access.supabase.from("profiles")
      .select("id,display_name,city,bio,instagram,tiktok,avatar_data")
      .eq("is_public", true).neq("id", access.user.id);
    if (query) profilesQuery = profilesQuery.or(variants.map((variant) => `display_name.ilike.%${variant}%`).join(","));
    const { data, error } = await profilesQuery.order("display_name").limit(directory ? 100 : 20);
    if (error) return fail("Could not search profiles.");
    const { data: connections, error: connectionError } = await access.supabase.from("friend_connections")
      .select("requester_id,addressee_id,status").or(`requester_id.eq.${access.user.id},addressee_id.eq.${access.user.id}`);
    if (connectionError) return fail("Could not load friend requests.");
    const byUser = new Map((connections || []).map((item) => [item.requester_id === access.user.id ? item.addressee_id : item.requester_id, item]));
    const users = (data || []).map((profile) => ({ ...toFriend(profile, byUser.get(profile.id)?.status || "none", byUser.get(profile.id)?.addressee_id === access.user.id), connectionStatus: byUser.get(profile.id)?.status || "none" }));
    if (query) {
      const { data: ownProfile } = await access.supabase.from("profiles").select("id,display_name,city,bio,instagram,tiktok,avatar_data").eq("id", access.user.id).maybeSingle();
      if (ownProfile && variants.some((variant) => ownProfile.display_name.toLocaleLowerCase().includes(variant))) {
        users.unshift({ ...toFriend(ownProfile, "self", false), connectionStatus: "self" });
      }
    }
    return Response.json({ users }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const { data: connections, error } = await access.supabase.from("friend_connections")
    .select("requester_id,addressee_id,status,created_at")
    .or(`requester_id.eq.${access.user.id},addressee_id.eq.${access.user.id}`).order("created_at", { ascending: false }).limit(200);
  if (error) return fail("Could not load friend connections.");
  const activeConnections = (connections || []).filter((item) => item.status !== "blocked");
  const otherIds = [...new Set(activeConnections.map((item) => item.requester_id === access.user.id ? item.addressee_id : item.requester_id))];
  const { data: profiles, error: profileError } = otherIds.length
    ? await access.supabase.from("profiles").select("id,display_name,city,bio,instagram,tiktok,avatar_data").in("id", otherIds)
    : { data: [], error: null };
  if (profileError) return fail("Could not load friend profiles.");
  const byId = new Map((profiles || []).map((profile) => [profile.id, profile]));
  const result = activeConnections.flatMap((item) => {
    const incoming = item.addressee_id === access.user.id;
    const profile = byId.get(incoming ? item.requester_id : item.addressee_id);
    return profile ? [toFriend(profile, item.status, incoming)] : [];
  });
  return Response.json({ friends: result }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid JSON.", 400); }
  const target = typeof body.userId === "string" ? body.userId : "";
  if (!/^[0-9a-f-]{36}$/i.test(target) || target === access.user.id) return fail("Select a valid profile.", 400);
  const { data: profile, error: profileError } = await access.supabase.from("profiles").select("id,is_public").eq("id", target).maybeSingle();
  if (profileError || !profile?.is_public) return fail("This profile is not available for friend requests.", 404);
  const { data: existing, error: existingError } = await access.supabase.from("friend_connections")
    .select("requester_id,addressee_id,status")
    .or(`and(requester_id.eq.${access.user.id},addressee_id.eq.${target}),and(requester_id.eq.${target},addressee_id.eq.${access.user.id})`).maybeSingle();
  if (existingError) return fail("Could not check the existing connection.");
  if (existing) return fail("A connection request already exists.", 409);
  const { error } = await access.supabase.from("friend_connections").insert({ requester_id: access.user.id, addressee_id: target, status: "pending" });
  if (error) return fail(error.code === "23505" ? "A connection request already exists." : "Could not send the friend request.", error.code === "23505" ? 409 : 500);
  return Response.json({ sent: true }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return fail("Invalid JSON.", 400); }
  const requester = typeof body.requesterId === "string" ? body.requesterId : "";
  if (!/^[0-9a-f-]{36}$/i.test(requester) || !["accepted", "blocked"].includes(String(body.status))) return fail("Request update is invalid.", 400);
  const { data, error } = await access.supabase.from("friend_connections").update({ status: body.status }).eq("requester_id", requester).eq("addressee_id", access.user.id).eq("status", "pending").select("requester_id").maybeSingle();
  if (error) return fail("Could not update the request.");
  if (!data) return fail("Incoming request was not found.", 404);
  return Response.json({ updated: true }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: Request) {
  const access = await current();
  if ("response" in access) return access.response;
  const other = new URL(request.url).searchParams.get("userId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(other) || other === access.user.id) return fail("Connection ID is invalid.", 400);
  const { data, error } = await access.supabase.from("friend_connections").delete()
    .or(`and(requester_id.eq.${access.user.id},addressee_id.eq.${other}),and(requester_id.eq.${other},addressee_id.eq.${access.user.id})`).select("requester_id");
  if (error) return fail("Could not remove the connection.");
  if (!data?.length) return fail("Connection was not found.", 404);
  return Response.json({ removed: true }, { headers: { "Cache-Control": "private, no-store" } });
}
