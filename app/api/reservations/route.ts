import { createSupabaseServerClient } from "@/lib/supabase/server";

const unavailable = () => Response.json({ error: "Database connection is not configured." }, { status: 503 });
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
async function context() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { response: unavailable() } as const;
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { response: Response.json({ error: "Sign in required." }, { status: 401 }) } as const;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { response: Response.json({ error: "Could not verify account permissions." }, { status: 500 }) } as const;
  return { supabase, user, isAdmin: profile?.role === "admin" } as const;
}

export async function GET() {
  const access = await context();
  if ("response" in access) return access.response;
  let query = access.supabase.from("reservations").select("id,user_id,place_id,place_name,reservation_date,reservation_time,guest_count,description,status,created_at").order("reservation_date", { ascending: true });
  if (!access.isAdmin) query = query.eq("user_id", access.user.id);
  const { data, error } = await query;
  if (error) return Response.json({ error: "Could not load bookings." }, { status: 500 });
  return Response.json({ reservations: (data || []).map((item) => ({ id: item.id, placeId: item.place_id, place: item.place_name, date: item.reservation_date, time: item.reservation_time.slice(0, 5), guests: item.guest_count, description: item.description, status: item.status, userId: item.user_id })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const access = await context();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const placeId = typeof body.place_id === "string" ? body.place_id.trim() : "";
  const placeName = typeof body.place_name === "string" ? body.place_name.trim() : "";
  const clientId = typeof body.client_id === "string" ? body.client_id.trim() : "";
  const time = typeof body.reservation_time === "string" ? body.reservation_time : "";
  const guests = Number(body.guest_count);
  if (!/^[a-z0-9-]{1,100}$/i.test(placeId) || !placeName || placeName.length > 160 || !clientId || clientId.length > 120 || !validDate(body.reservation_date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Number.isInteger(guests) || guests < 1 || guests > 20 || typeof body.description !== "string" || body.description.length > 500) {
    return Response.json({ error: "Booking details are invalid." }, { status: 400 });
  }
  const { data, error } = await access.supabase.from("reservations").upsert({ user_id: access.user.id, client_id: clientId, place_id: placeId, place_name: placeName, reservation_date: body.reservation_date, reservation_time: time, guest_count: guests, description: body.description }, { onConflict: "user_id,client_id" }).select("id,user_id,place_id,place_name,reservation_date,reservation_time,guest_count,description,status,created_at").single();
  if (error) return Response.json({ error: "Could not save booking." }, { status: 500 });
  return Response.json({ reservation: { id: data.id, placeId: data.place_id, place: data.place_name, date: data.reservation_date, time: data.reservation_time.slice(0, 5), guests: data.guest_count, description: data.description, status: data.status, userId: data.user_id } }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
}

export async function PATCH(request: Request) {
  const access = await context();
  if ("response" in access) return access.response;
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }
  const id = typeof body.id === "string" ? body.id : "";
  const status = body.status;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["accepted", "rejected"].includes(String(status))) return Response.json({ error: "Booking status is invalid." }, { status: 400 });
  const query = access.supabase.from("reservations").update({ status }).eq("id", id);
  if (!access.isAdmin) return Response.json({ error: "Only administrators can decide a booking." }, { status: 403 });
  const { data, error } = await query.select("id,status").maybeSingle();
  if (error) return Response.json({ error: "Could not update booking." }, { status: 500 });
  if (!data) return Response.json({ error: "Booking was not found or is already decided." }, { status: 404 });
  return Response.json({ id: data.id, status: data.status }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: Request) {
  const access = await context();
  if ("response" in access) return access.response;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Booking ID is invalid." }, { status: 400 });
  const { data, error } = await access.supabase.from("reservations").delete().eq("id", id).eq("user_id", access.user.id).eq("status", "pending").select("id").maybeSingle();
  if (error) return Response.json({ error: "Could not cancel booking." }, { status: 500 });
  if (!data) return Response.json({ error: "Only a pending booking can be cancelled." }, { status: 404 });
  return Response.json({ deleted: true }, { headers: { "Cache-Control": "private, no-store" } });
}
