import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type UserSettings = {
  habits?: Array<{ id: string; title: string; icon: string }>;
  wellness?: { goals: string[]; activityLevel: "light" | "moderate" | "active"; vegetarian: boolean; lactoseFree: boolean; allergies: string };
  calorieGoal?: number;
  mapCity?: string;
  mapVisited?: string[];
  mapFavorites?: string[];
  checkedGroceries?: Record<string, string[]>;
  locale?: "kk" | "ru" | "en";
  theme?: "light" | "dark";
  assistantMessages?: Array<{ id: string; role: "user" | "bot"; text: string }>;
};

export async function patchUserSettings(patch: UserSettings) {
  const supabase = createSupabaseBrowserClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  const response = await fetch("/api/user-settings", {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patch }),
  });
  const result = await response.json().catch(() => ({})) as { settings?: UserSettings; error?: string };
  if (!response.ok) throw new Error(result.error || "Could not sync personal settings with Supabase.");
  return result.settings || {};
}
