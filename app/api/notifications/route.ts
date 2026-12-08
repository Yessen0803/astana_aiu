import { createHash } from "node:crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const unavailable = () => Response.json({ error: "Database connection is not configured." }, { status: 503 });
async function context() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: unavailable() } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: Response.json({ error: "Sign in required." }, { status: 401 }) } as const;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { response: Response.json({ error: "Could not verify account permissions." }, { status: 500 }) } as const;
  return { supabase, user, isAdmin: profile?.role === "admin" } as const;
}
function stableUuid(seed: string) {
  const chars = createHash("sha256").update(seed).digest("hex").slice(0, 32).split("");
  chars[12] = "5";
  chars[16] = ((Number.parseInt(chars[16], 16) & 3) | 8).toString(16);
  const value = chars.join("");
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

export async function GET() {
  const access = await context();
  if ("response" in access) return access.response;
  const { data, error } = await access.supabase.from("notifications").select("id,title,body,icon,read_at,created_at").eq("user_id", access.user.id).order("created_at", { ascending: false }).limit(100);
  if (error) return Response.json({ error: "Could not load notifications." }, { status: 500 });
  return Response.json({ notifications: (data || []).map((item) => ({ id: item.id, title: item.title, message: item.body, icon: item.icon, read: Boolean(item.read_at), createdAt: item.created_at })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await context();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const message = typeof body.body === "string" ? body.body.trim() : "";
  const icon = typeof body.icon === "string" && /^[a-z-]{1,40}$/i.test(body.icon) ? body.icon : "notifications";
  const clientId = typeof body.client_id === "string" ? body.client_id.trim() : "";
  if (!title || title.length > 120 || !message || message.length > 1000 || !clientId || clientId.length > 120) return Response.json({ error: "Notification details are invalid." }, { status: 400 });

  if (body.broadcast === true) {
    if (!access.isAdmin) return Response.json({ error: "Administrator access required." }, { status: 403 });
    const { data: sent, error } = await access.supabase.rpc("admin_broadcast_notification", {
      p_client_id: clientId, p_title: title, p_body: message, p_icon: icon,
    });
    if (error) {
      const status = error.code === "42501" ? 403 : error.code === "PGRST202" ? 503 : 500;
      return Response.json({ error: status === 503 ? "Apply the notification delivery migration first." : "Could not send notification to registered users." }, { status });
    }
    return Response.json({ sent: Number(sent) || 0 }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  }

  const { data, error } = await access.supabase.from("notifications").upsert({ id: stableUuid(`${access.user.id}:${clientId}`), user_id: access.user.id, title, body: message, icon }, { onConflict: "id" }).select("id,title,body,icon,read_at,created_at").single();
  if (error) return Response.json({ error: "Could not save notification." }, { status: 500 });
  return Response.json({ notification: { id: data.id, title: data.title, message: data.body, icon: data.icon, read: Boolean(data.read_at), createdAt: data.created_at } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const access = await context();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const ids = Array.isArray(body.ids) ? body.ids.filter((value): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value)) : typeof body.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? [body.id] : [];
  if (!ids.length || ids.length > 100 || typeof body.read !== "boolean") return Response.json({ error: "Notification selection is invalid." }, { status: 400 });
  const { error } = await access.supabase.from("notifications").update({ read_at: body.read ? new Date().toISOString() : null }).eq("user_id", access.user.id).in("id", ids);
  if (error) return Response.json({ error: "Could not update notifications." }, { status: 500 });
  return Response.json({ updated: true }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: Request) {
  const access = await context();
  if ("response" in access) return access.response;
  const { searchParams } = new URL(request.url);
  const readOnly = searchParams.get("read") === "true";
  const unreadOnly = searchParams.get("unread") === "true";
  let query = access.supabase.from("notifications").delete().eq("user_id", access.user.id);
  if (readOnly) query = query.not("read_at", "is", null);
  else if (unreadOnly) query = query.is("read_at", null);
  else if (searchParams.get("all") !== "true") return Response.json({ error: "A delete filter is required." }, { status: 400 });
  const { error } = await query;
  if (error) return Response.json({ error: "Could not clear notifications." }, { status: 500 });
  return Response.json({ deleted: true }, { headers: { "Cache-Control": "private, no-store" } });
}
