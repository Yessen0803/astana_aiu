import { createHash } from "node:crypto";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const unavailable = () => Response.json({ error: "Supabase is not configured." }, { status: 503 });
const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return unavailable();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { data, error } = await supabase.from("activity_logs")
    .select("id,activity_date,activity_name,duration_minutes")
    .eq("user_id", user.id)
    .order("activity_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return Response.json({ error: "Could not load activities." }, { status: 500 });

  const dates = [...new Set((data || []).map((item) => item.activity_date))];
  const { data: dailyLogs, error: dailyLogError } = dates.length
    ? await supabase.from("daily_logs").select("log_date,steps,sleep_start,sleep_end,mood").eq("user_id", user.id).in("log_date", dates)
    : { data: [], error: null };
  if (dailyLogError) return Response.json({ error: "Could not load activity context." }, { status: 500 });
  const dayByDate = new Map((dailyLogs || []).map((day) => [day.log_date, day]));

  return Response.json({ activities: (data || []).map((item) => ({
    id: item.id,
    date: item.activity_date,
    name: item.activity_name,
    minutes: item.duration_minutes,
    steps: dayByDate.get(item.activity_date)?.steps || 0,
    sleepStart: dayByDate.get(item.activity_date)?.sleep_start || "",
    sleepEnd: dayByDate.get(item.activity_date)?.sleep_end || "",
    mood: dayByDate.get(item.activity_date)?.mood || "",
  })) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return unavailable();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; }
  catch { return Response.json({ error: "Invalid JSON." }, { status: 400 }); }

  const input = Array.isArray(body.activities) ? body.activities : [body];
  if (!input.length || input.length > 500) return Response.json({ error: "Activity list is invalid." }, { status: 400 });
  const rows: Array<{ id: string; user_id: string; activity_date: string; activity_name: string; duration_minutes: number }> = [];
  for (const value of input) {
    if (!value || typeof value !== "object") return Response.json({ error: "Activity fields are invalid." }, { status: 400 });
    const activity = value as Record<string, unknown>;
    const name = typeof activity.activity_name === "string" ? activity.activity_name.trim() : "";
    const clientId = typeof activity.client_activity_id === "string" ? activity.client_activity_id.trim() : "";
    const minutes = Number(activity.duration_minutes);
    if (!validDate(activity.activity_date) || !name || name.length > 120 || !clientId || clientId.length > 120 || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
      return Response.json({ error: "Activity fields are invalid." }, { status: 400 });
    }
    const chars = createHash("sha256").update(`${user.id}:${clientId}`).digest("hex").slice(0, 32).split("");
    chars[12] = "5";
    chars[16] = ((Number.parseInt(chars[16], 16) & 3) | 8).toString(16);
    const hex = chars.join("");
    rows.push({
      id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
      user_id: user.id,
      activity_date: activity.activity_date,
      activity_name: name,
      duration_minutes: minutes,
    });
  }

  const { data, error } = await supabase.from("activity_logs").upsert(rows, { onConflict: "id" })
    .select("id,activity_date,activity_name,duration_minutes");
  if (error) return Response.json({ error: "Could not save activity." }, { status: 500 });

  return Response.json({ activities: (data || []).map((item) => ({ id: item.id, date: item.activity_date, name: item.activity_name, minutes: item.duration_minutes })) }, {
    status: 201,
    headers: { "Cache-Control": "private, no-store" },
  });
}
