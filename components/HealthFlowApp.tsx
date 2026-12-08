"use client";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { PageIntro } from "@/components/sections/PageIntro";
import { TodayView } from "@/components/sections/TodaySection";
import { PlanningView } from "@/components/sections/PlanningSection";
import { MovementView } from "@/components/sections/MovementSection";
import { CareView } from "@/components/sections/CareSection";
import { ProgressView } from "@/components/sections/ProgressSection";
import { NotificationsView, NotificationDetailPage } from "@/components/sections/NotificationSection";
import { FriendsView } from "@/components/sections/FriendsSection";
import { SupportPage } from "@/components/sections/SupportSection";
import { AdminView, adminNavigation, type AdminPageId } from "@/components/sections/AdminSection";
import { RestaurantView } from "@/components/sections/RestaurantSection";
import { ProfileEditPage, ProfileView } from "@/components/sections/ProfileSection";
import type { Activity, ActivityCatalogItem, DayData, Friend, Habit, HealthNotification, Reservation, SupportMessage, SupportThread } from "@/lib/healthflow-types";
import { defaultHabits, emptyDay, formatSleepDuration, initials, normalizeSocialLink, read, restaurants, save, saveProfileData, sleepMinutes, todayKey } from "@/lib/healthflow-app";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import AppIcon from "@/components/AppIcon";
import Board from "@/components/Board";
import type { Recipe } from "@/data/requests";
import AchievementGrid from "@/components/AchievementGrid";
import CommunityFeed from "@/components/CommunityFeed";
import { trainingRecordFromDay, type ActivityContext, type ActivityTrainingRecord } from "@/lib/activity-recommender";
import RegistrationScreen from "@/components/RegistrationScreen";
import SupportBot from "@/components/SupportBot";
import WellnessPreferences from "@/components/WellnessPreferences";
import { formatDate, formatWeekday, localDayKey, localizeStoredText, t, type HealthView, type Locale, type Theme } from "@/lib/healthflow";
import { createSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { patchUserSettings, type UserSettings } from "@/lib/user-settings";

const views: { id: HealthView; icon: string; label: string }[] = [
  { id: "today", icon: "home", label: "Today" }, { id: "planning", icon: "calendar", label: "Planning" }, { id: "nutrition", icon: "bowl", label: "Nutrition" },
  { id: "movement", icon: "movement", label: "Movement" }, { id: "care", icon: "heart", label: "Care" },
  { id: "progress", icon: "chart", label: "Progress" }, { id: "notifications", icon: "notifications", label: "Notifications" }, { id: "community", icon: "community", label: "Community" }, { id: "friends", icon: "friends", label: "Friends" },
  { id: "restaurants", icon: "restaurants", label: "Restaurants" }, { id: "profile", icon: "profile", label: "Profile" }, { id: "support", icon: "support", label: "Support" }, { id: "admin", icon: "settings", label: "Admin" },
];
const viewRoutes: Record<HealthView, string> = {
  today: "today", planning: "schedule", nutrition: "nutrition", movement: "movement",
  care: "care", progress: "progress", notifications: "notifications", community: "community",
  friends: "friends", restaurants: "restaurants", profile: "profile", support: "support", admin: "admin",
};
const routeViews: Record<string, HealthView> = {
  today: "today", schedule: "planning", planning: "planning", nutrition: "nutrition", movement: "movement",
  care: "care", progress: "progress", notifications: "notifications", community: "community",
  friends: "friends", restaurants: "restaurants", profile: "profile", support: "support", admin: "admin",
};
function viewFromPathname(pathname: string): HealthView {
  const segment = pathname.split("/").filter(Boolean)[0];
  return segment ? routeViews[segment] ?? "today" : "today";
}
function adminPageFromPathname(pathname: string): AdminPageId {
  const page = pathname.split("/").filter(Boolean)[1] as AdminPageId | undefined;
  return adminNavigation.some((item) => item.id === page) ? page! : "overview";
}
function adminNavigationLabel(locale: Locale, item: (typeof adminNavigation)[number]) {
  if (item.id === "meals") return locale === "kk" ? "Тағамдар" : locale === "ru" ? "Блюда" : "Meals";
  return t(locale, item.label);
}
export default function HealthFlowApp() {
  const pathname = usePathname();
  const router = useRouter();
  const [view, setView] = useState<HealthView>(() => viewFromPathname(pathname));
  const [locale, setLocale] = useState<Locale>("kk");
  const [theme, setTheme] = useState<Theme>("light");
  const [name, setName] = useState("Есен Абдукарим");
  const [bio, setBio] = useState("Өз қарқыныммен, күн сайын жақсырақ.");
  const [city, setCity] = useState("Астана");
  const [focusDate, setFocusDate] = useState(todayKey());
  const [day, setDay] = useState<DayData>(emptyDay());
  const [habits, setHabits] = useState<Habit[]>(defaultHabits);
  const [customHabit, setCustomHabit] = useState("");
  const [customWorkout, setCustomWorkout] = useState("");
  const [stepInput, setStepInput] = useState("6000");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profilePublic, setProfilePublic] = useState(false);
  const [instagram, setInstagram] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [backendUserId, setBackendUserId] = useState("");
  const [mealCatalog, setMealCatalog] = useState<Recipe[]>([]);
  const [activityCatalog, setActivityCatalog] = useState<ActivityCatalogItem[]>([]);
  const [restaurantCatalog, setRestaurantCatalog] = useState<typeof restaurants>([]);
  const [catalogStatus, setCatalogStatus] = useState<"loading" | "ready" | "error">("loading");
  const [monthlyHealthData, setMonthlyHealthData] = useState<{ month: string; logs: Record<string, DayData>; mealPlans: Array<{ date: string; slot: string; recipeId: string; servings: number }> } | null>(null);
  const persistMealPlanToBackend = useCallback((plan: { date: string; slot: "breakfast" | "lunch" | "dinner"; meal?: { recipeId: string; servings: number } }) => {
    if (!backendUserId) return;
    const request = plan.meal
      ? fetch("/api/meal-plan", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan_date: plan.date, meal_slot: plan.slot, recipe_id: plan.meal.recipeId, servings: plan.meal.servings }) })
      : fetch(`/api/meal-plan?date=${encodeURIComponent(plan.date)}&slot=${encodeURIComponent(plan.slot)}`, { method: "DELETE" });
    void request.then((response) => { if (!response.ok) setToast(t(locale, "Meal plan is saved on this device; server sync failed.")); }).catch(() => setToast(t(locale, "Meal plan is saved on this device; server sync failed.")));
  }, [backendUserId, locale]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [activityTrainingData, setActivityTrainingData] = useState<ActivityTrainingRecord[]>([]);
  const [activitiesFromDatabase, setActivitiesFromDatabase] = useState(false);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [friendsConnected, setFriendsConnected] = useState(false);
  const [friendSearchResults, setFriendSearchResults] = useState<Friend[]>([]);
  const [friendQuery, setFriendQuery] = useState("");
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [booking, setBooking] = useState<{ id: string; date: string; time: string; guests: number } | null>(null);
  const [bookingSaving, setBookingSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [notifications, setNotifications] = useState<HealthNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<HealthNotification | null>(null);
  const [supportThreads, setSupportThreads] = useState<SupportThread[]>([]);
  const [supportDraft, setSupportDraft] = useState("");
  const [supportSending, setSupportSending] = useState(false);
  const [adminSettings, setAdminSettings] = useState({ stepGoal: 8000, waterGoal: 2000, communityEnabled: true });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const profile = read<{ name?: string; bio?: string; photo?: string; instagram?: string; tiktok?: string; isPublic?: boolean }>("hf:profile", {});
    setLocale(read<Locale>("hf:locale", "kk")); setTheme(read<Theme>("hf:theme", "light"));
    setName(profile.name || "Есен Абдукарим"); setBio(profile.bio || "Өз қарқыныммен, күн сайын жақсырақ."); setProfilePhoto(profile.photo || ""); setInstagram(profile.instagram || ""); setTiktok(profile.tiktok || ""); setProfilePublic(profile.isPublic || false);
    setCity(read("hf:city-name", "Астана")); setHabits(read("hf:habits", defaultHabits));
    let account = read<{ email?: string; role?: string } | null>("hf:account", null);
    const isOldDemoAdmin = account?.email?.toLowerCase() === "admin@healthflow.local";
    if (isOldDemoAdmin) {
      account = null;
      save("hf:account", null);
      const cleanProfile = { name: "Есен Абдукарим", bio: "Өз қарқыныммен, күн сайын жақсырақ." };
      save("hf:profile", cleanProfile);
      setName(cleanProfile.name); setBio(cleanProfile.bio); setProfilePhoto("");
    }
    const guestAccess = read<boolean>("hf:guest-access", false);
    setAccountEmail(account?.email || ""); setIsAdmin(false); setAuthorized(Boolean((account?.email && account.role !== "admin") || guestAccess));
    setNotifications(read<HealthNotification[]>("hf:notifications", []));
    setSupportThreads(read<SupportThread[]>("hf:support-inbox", []));
    setAdminSettings({ stepGoal: 8000, waterGoal: 2000, communityEnabled: true, ...read<Partial<{ stepGoal: number; waterGoal: number; communityEnabled: boolean }>>("hf:admin-settings", {}) });
    const savedActivities = read<Activity[]>("hf:activity-log", []);
    setActivities(savedActivities);
    setActivityTrainingData(savedActivities.map((activity) => trainingRecordFromDay(activity, read(`hf:day:${activity.date}`, emptyDay()))));
    setFriends([]); setReservations(read("hf:reservations", []));
    setReady(true);
  }, []);
  useEffect(() => {
    let cancelled = false;
    const loadCatalog = () => { void fetch("/api/catalog", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Catalogs are unavailable");
      const result = await response.json() as { meals?: Recipe[]; activities?: ActivityCatalogItem[]; restaurants?: typeof restaurants };
      if (cancelled) return;
      setMealCatalog(Array.isArray(result.meals) ? result.meals : []);
      setActivityCatalog(Array.isArray(result.activities) ? result.activities : []);
      if (Array.isArray(result.restaurants)) setRestaurantCatalog(result.restaurants);
      setCatalogStatus("ready");
    }).catch(() => { if (!cancelled) setCatalogStatus("error"); }); };
    loadCatalog();
    window.addEventListener("healthflow:catalog-updated", loadCatalog);
    return () => { cancelled = true; window.removeEventListener("healthflow:catalog-updated", loadCatalog); };
  }, []);
  useEffect(() => {
    if (!ready || !isSupabaseConfigured()) return;
    let cancelled = false;
    async function restoreSupabaseAccount() {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) return;
      try {
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        let user = currentUser;
        if (!user && read<boolean>("hf:guest-access", false)) {
          const anonymous = await supabase.auth.signInAnonymously({ options: { data: { display_name: name, city } } });
          if (!anonymous.error) user = anonymous.data.user;
        }
        if (!user || cancelled) return;
        setBackendUserId(user.id);
        const response = await fetch("/api/profile", { cache: "no-store" });
        const result = response.ok ? await response.json() as { profile?: { display_name?: string; city?: string; bio?: string; role?: string; instagram?: string; tiktok?: string; avatar_data?: string | null; is_public?: boolean } | null } : null;
        if (cancelled) return;
        const profile = result?.profile;
        const restoredName = profile?.display_name || String(user.user_metadata.display_name || "HealthFlow user");
        const restoredCity = profile?.city || String(user.user_metadata.city || "Астана");
        setName(restoredName); setCity(restoredCity); setBio(profile?.bio || ""); setInstagram(profile?.instagram || ""); setTiktok(profile?.tiktok || ""); setProfilePhoto(profile?.avatar_data || ""); setProfilePublic(Boolean(profile?.is_public));
        setAccountEmail(user.email || ""); setIsAdmin(profile?.role === "admin");
        save("hf:account", { email: user.email || "", role: profile?.role || "user" });
        save("hf:profile", { name: restoredName, city: restoredCity, bio: profile?.bio || "", photo: profile?.avatar_data || "", instagram: profile?.instagram || "", tiktok: profile?.tiktok || "", isPublic: Boolean(profile?.is_public) });
        save("hf:guest-access", false); setAuthorized(true);
      } catch { /* Keep the local demo entry flow available while offline. */ }
    }
    void restoreSupabaseAccount();
    return () => { cancelled = true; };
  }, [ready]);
  useEffect(() => {
    if (!ready) return;
    setView(viewFromPathname(pathname));
    setSelectedNotification(null);
    setSelectedFriend(null);
  }, [pathname, ready]);
  useEffect(() => {
    if (!backendUserId) return;
    let cancelled = false;
    async function loadSettings() {
      try {
        const response = await fetch("/api/user-settings", { cache: "no-store" });
        if (!response.ok) throw new Error("Could not load account settings from Supabase.");
        const result = await response.json() as { settings?: UserSettings };
        if (cancelled) return;
        const remote = result.settings || {};
        const migration: UserSettings = {};
        if (remote.locale === "kk" || remote.locale === "ru" || remote.locale === "en") { setLocale(remote.locale); save("hf:locale", remote.locale); }
        else { const legacy = read<Locale>("hf:locale", "kk"); if (["kk", "ru", "en"].includes(legacy)) migration.locale = legacy; }
        if (remote.theme === "light" || remote.theme === "dark") { setTheme(remote.theme); save("hf:theme", remote.theme); }
        else { const legacy = read<Theme>("hf:theme", "light"); if (legacy === "light" || legacy === "dark") migration.theme = legacy; }
        if (remote.habits) { save("hf:habits", remote.habits); setHabits(remote.habits as Habit[]); }
        else { const legacy = read<Habit[]>("hf:habits", defaultHabits); if (legacy.length !== defaultHabits.length || JSON.stringify(legacy) !== JSON.stringify(defaultHabits)) migration.habits = legacy; }
        if (remote.wellness) {
          save("hf:wellness-settings", remote.wellness);
          window.dispatchEvent(new Event("hf:wellness-preferences-change"));
        }
        else { try { const legacy = localStorage.getItem("hf:wellness-settings"); if (legacy) migration.wellness = JSON.parse(legacy); } catch {} }
        if (typeof remote.calorieGoal === "number") save("as-menu:kcal-target", remote.calorieGoal);
        else { const legacy = Number(localStorage.getItem("as-menu:kcal-target")); if (Number.isInteger(legacy) && legacy >= 500 && legacy <= 6000) migration.calorieGoal = legacy; }
        if (remote.mapCity) save("hf:city", remote.mapCity);
        else { const legacy = read<string>("hf:city", "astana"); if (legacy !== "astana") migration.mapCity = legacy; }
        for (const [key, localKey] of [["mapVisited", "hf:visited"], ["mapFavorites", "hf:favorites"]] as const) {
          const value = remote[key];
          if (value) save(localKey, value);
          else { const legacy = read<string[]>(localKey, []); if (legacy.length) migration[key] = legacy; }
        }
        if (remote.checkedGroceries) {
          for (const [month, ids] of Object.entries(remote.checkedGroceries)) save(`as-menu:checked:${month}`, ids);
        } else {
          const checkedGroceries: Record<string, string[]> = {};
          for (let index = 0; index < localStorage.length; index++) { const key = localStorage.key(index); if (key?.startsWith("as-menu:checked:")) { const month = key.slice("as-menu:checked:".length); try { checkedGroceries[month] = JSON.parse(localStorage.getItem(key) || "[]"); } catch {} } }
          if (Object.keys(checkedGroceries).length) migration.checkedGroceries = checkedGroceries;
        }
        window.dispatchEvent(new Event("hf:user-settings-loaded"));
        if (Object.keys(migration).length) await patchUserSettings(migration);
      } catch {
        if (!cancelled) window.dispatchEvent(new Event("hf:cloud-sync-failed"));
      }
    }
    void loadSettings();
    return () => { cancelled = true; };
  }, [backendUserId]);
  useEffect(() => {
    const failed = () => setToast(locale === "kk" ? "Жеке баптаулар Supabase-та сақталмады. Қайта көріңіз." : locale === "ru" ? "Не удалось сохранить настройки в Supabase. Повторите попытку." : "Could not save settings to Supabase. Try again.");
    window.addEventListener("hf:cloud-sync-failed", failed);
    return () => window.removeEventListener("hf:cloud-sync-failed", failed);
  }, [locale]);
  useEffect(() => {
    if (!ready || !authorized) return;
    const onAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
    if (isAdmin && !onAdminRoute) {
      setSelectedNotification(null);
      setSelectedFriend(null);
      router.replace("/admin");
    } else if (!isAdmin && onAdminRoute) {
      router.replace("/today");
    }
  }, [ready, authorized, isAdmin, pathname, router]);
  useEffect(() => { if (!ready) return; const savedDay = read(`hf:day:${focusDate}`, emptyDay()); setDay(savedDay); setStepInput(String(savedDay.steps || 6000)); }, [focusDate, ready]);
  useEffect(() => {
    if (!ready || !authorized || !isSupabaseConfigured()) return;
    let cancelled = false;
    async function loadRemoteDailyLog() {
      try {
        const response = await fetch(`/api/daily-log?date=${encodeURIComponent(focusDate)}`, { cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json() as { log?: { steps: number; water_ml: number; sleep_start: string; sleep_end: string; sleep_logged: boolean; mood: string; completed_habits: string[]; planned_activities: string[]; completed_activities: string[]; care_done: string[]; note: string } | null };
        if (cancelled || !result.log) return;
        const remoteDay: DayData = { ...emptyDay(), steps: result.log.steps, water: result.log.water_ml, sleepStart: result.log.sleep_start, sleepEnd: result.log.sleep_end, sleepLogged: result.log.sleep_logged, mood: result.log.mood, completedHabits: result.log.completed_habits || [], planned: result.log.planned_activities || [], done: result.log.completed_activities || [], careDone: result.log.care_done || [], note: result.log.note || "" };
        setDay(remoteDay); setStepInput(String(remoteDay.steps || 6000)); save(`hf:day:${focusDate}`, remoteDay);
      } catch { /* Keep the device copy available when offline. */ }
    }
    void loadRemoteDailyLog();
    return () => { cancelled = true; };
  }, [focusDate, ready, authorized]);
  useEffect(() => {
    if (!ready || !authorized || !backendUserId || !isSupabaseConfigured()) { setMonthlyHealthData(null); return; }
    let cancelled = false;
    const month = focusDate.slice(0, 7);
    setMonthlyHealthData((current) => current?.month === month ? current : { month, logs: {}, mealPlans: [] });
    void (async () => {
      try {
        const [logsResponse, plansResponse] = await Promise.all([
          fetch(`/api/daily-log?month=${encodeURIComponent(month)}`, { cache: "no-store" }),
          fetch(`/api/meal-plan?month=${encodeURIComponent(month)}`, { cache: "no-store" }),
        ]);
        if (!logsResponse.ok || !plansResponse.ok) throw new Error("Monthly health data is unavailable");
        const [logsResult, plansResult] = await Promise.all([
          logsResponse.json() as Promise<{ logs?: Array<{ log_date: string; steps: number; water_ml: number; sleep_start: string; sleep_end: string; sleep_logged: boolean; mood: string; completed_habits: string[]; planned_activities: string[]; completed_activities: string[]; care_done: string[]; note: string }> }>,
          plansResponse.json() as Promise<{ meals?: Array<{ plan_date: string; meal_slot: string; recipe_id: string; servings: number }> }>,
        ]);
        const logs: Record<string, DayData> = {};
        for (const item of logsResult.logs || []) logs[item.log_date] = {
          ...emptyDay(), steps: item.steps, water: item.water_ml, sleepStart: item.sleep_start, sleepEnd: item.sleep_end,
          sleepLogged: item.sleep_logged, mood: item.mood, completedHabits: item.completed_habits || [],
          planned: item.planned_activities || [], done: item.completed_activities || [], careDone: item.care_done || [], note: item.note || "",
        };
        // Copy meaningful device-only daily logs for this month into the signed-in user's account.
        const remoteDates = new Set(Object.keys(logs));
        const localDates: string[] = [];
        const prefix = `hf:day:${month}-`;
        for (let index = 0; index < localStorage.length; index++) {
          const key = localStorage.key(index);
          if (!key?.startsWith(prefix)) continue;
          const date = key.slice("hf:day:".length);
          if (remoteDates.has(date)) continue;
          try {
            const value = JSON.parse(localStorage.getItem(key) || "null") as DayData | null;
            if (value && (value.steps || value.water || value.sleepLogged || value.mood || value.completedHabits?.length || value.planned?.length || value.done?.length || value.careDone?.length || value.note)) localDates.push(date);
          } catch { /* Ignore an invalid local cache entry. */ }
        }
        const synced = await Promise.all(localDates.map(async (date) => {
          const value = read<DayData>(`hf:day:${date}`, emptyDay());
          const response = await fetch("/api/daily-log", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ log_date: date, steps: value.steps, water_ml: value.water, sleep_start: value.sleepStart, sleep_end: value.sleepEnd, sleep_logged: value.sleepLogged, mood: value.mood, completed_habits: value.completedHabits, planned_activities: value.planned, completed_activities: value.done, care_done: value.careDone, note: value.note }) });
          return response.ok ? { date, value } : null;
        }));
        for (const item of synced) if (item) logs[item.date] = item.value;
        const mealPlans = (plansResult.meals || []).map((item) => ({ date: item.plan_date, slot: item.meal_slot, recipeId: item.recipe_id, servings: item.servings }));
        if (!cancelled) setMonthlyHealthData({ month, logs, mealPlans });
      } catch { if (!cancelled) setMonthlyHealthData(null); }
    })();
    return () => { cancelled = true; };
  }, [ready, authorized, backendUserId, focusDate]);
  useEffect(() => {
    if (!ready || !authorized || !backendUserId) return;
    let cancelled = false;
    const localActivities = read<Activity[]>("hf:activity-log", []);
    setActivities([]);
    setActivityTrainingData([]);
    setActivitiesFromDatabase(false);
    void (async () => {
      const unsynced = localActivities.filter((item) => item.id.startsWith("act-")).slice(0, 500);
      let syncFailed = false;
      if (unsynced.length) {
        try {
          const syncResponse = await fetch("/api/activities", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ activities: unsynced.map((item) => ({ client_activity_id: item.id, activity_date: item.date, activity_name: item.name, duration_minutes: item.minutes })) }),
          });
          syncFailed = !syncResponse.ok;
        } catch { syncFailed = true; }
      }
      try {
        const response = await fetch("/api/activities", { cache: "no-store" });
        if (!response.ok) throw new Error("Activity history could not be loaded");
        const result = await response.json() as { activities?: ActivityTrainingRecord[] };
        if (cancelled || !Array.isArray(result.activities)) return;
        if (syncFailed && result.activities.length === 0) {
          setActivities(localActivities);
          setActivityTrainingData(localActivities.map((activity) => trainingRecordFromDay(activity, read(`hf:day:${activity.date}`, emptyDay()))));
          setActivitiesFromDatabase(false);
          return;
        }
        setActivities(result.activities);
        setActivityTrainingData(result.activities);
        setActivitiesFromDatabase(true);
        save("hf:activity-log", result.activities);
      } catch {
        if (!cancelled) {
          setActivities(localActivities);
          setActivityTrainingData(localActivities.map((activity) => trainingRecordFromDay(activity, read(`hf:day:${activity.date}`, emptyDay()))));
          setActivitiesFromDatabase(false);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [ready, authorized, backendUserId]);
  useEffect(() => {
    if (!ready || !authorized || !backendUserId || !isSupabaseConfigured()) return;
    let cancelled = false;
    void (async () => {
      const local = read<Reservation[]>("hf:reservations", []);
      let syncFailed = false;
      for (const item of local.filter((reservation) => reservation.id.startsWith("res-")).slice(0, 100)) {
        const place = restaurantCatalog.find((candidate) => candidate.name === item.place);
        try {
          const response = await fetch("/api/reservations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: item.id, place_id: item.placeId || place?.id || `local-${item.id.slice(4)}`, place_name: item.place, reservation_date: item.date, reservation_time: item.time, guest_count: item.guests, description: item.description || "" }) });
          if (!response.ok) { syncFailed = true; continue; }
          const result = await response.json() as { reservation?: Reservation };
          if (result.reservation) {
            const migrated = read<Reservation[]>("hf:reservations", []).map((row) => row.id === item.id ? result.reservation! : row);
            save("hf:reservations", migrated);
          }
        } catch { syncFailed = true; }
      }
      try {
        const response = await fetch("/api/reservations", { cache: "no-store" });
        if (!response.ok) throw new Error("Reservations could not be loaded");
        const result = await response.json() as { reservations?: Reservation[] };
        if (cancelled || !Array.isArray(result.reservations)) return;
        if (syncFailed && result.reservations.length === 0) return;
        setReservations(result.reservations);
        save("hf:reservations", result.reservations);
      } catch { /* Keep local reservations available offline. */ }
    })();
    return () => { cancelled = true; };
  }, [ready, authorized, backendUserId, isAdmin, restaurantCatalog]);
  useEffect(() => {
    if (!ready || !authorized || !backendUserId || !isSupabaseConfigured()) return;
    let cancelled = false;
    void (async () => {
      const local = read<HealthNotification[]>("hf:notifications", []);
      for (const item of local.filter((notification) => !/^[0-9a-f-]{36}$/i.test(notification.id)).slice(0, 100)) {
        try {
          await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: item.id, title: item.title, body: item.message, icon: item.icon }) });
        } catch { /* Local reminders remain available if sync is offline. */ }
      }
      try {
        const response = await fetch("/api/notifications", { cache: "no-store" });
        if (!response.ok) return;
        const result = await response.json() as { notifications?: HealthNotification[] };
        if (!cancelled && Array.isArray(result.notifications)) { setNotifications(result.notifications); save("hf:notifications", result.notifications); }
      } catch { /* Keep local reminders when offline. */ }
    })();
    return () => { cancelled = true; };
  }, [ready, authorized, backendUserId]);
  useEffect(() => {
    if (!ready || !authorized || !backendUserId) { setFriendsConnected(false); setFriendSearchResults([]); return; }
    let cancelled = false;
    void fetch("/api/friends", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) throw new Error("Friend list could not be loaded");
      const result = await response.json() as { friends?: Friend[] };
      if (cancelled || !Array.isArray(result.friends)) return;
      setFriends(result.friends.filter((friend) => friend.connectionStatus !== "blocked"));
      setFriendsConnected(true);
    }).catch(() => { if (!cancelled) setFriendsConnected(false); });
    return () => { cancelled = true; };
  }, [ready, authorized, backendUserId]);
  useEffect(() => {
    if (!friendsConnected || !backendUserId || (friendQuery.trim().length > 0 && friendQuery.trim().length < 2)) { setFriendSearchResults([]); return; }
    let cancelled = false;
    const query = friendQuery.trim();
    const endpoint = query ? `/api/friends?q=${encodeURIComponent(query)}` : "/api/friends?directory=true";
    const timer = window.setTimeout(() => {
      void fetch(endpoint, { cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error("Profile search failed");
        const result = await response.json() as { users?: Friend[] };
        if (!cancelled) setFriendSearchResults(Array.isArray(result.users) ? result.users : []);
      }).catch(() => { if (!cancelled) setFriendSearchResults([]); });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [friendsConnected, backendUserId, friendQuery]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(""), 2600); return () => window.clearTimeout(timer); }, [toast]);
  useEffect(() => { document.documentElement.lang = locale === "kk" ? "kk" : locale; }, [locale]);
  useEffect(() => {
    function syncSupport(event: StorageEvent) { if (event.key === "hf:support-inbox") setSupportThreads(read<SupportThread[]>("hf:support-inbox", [])); }
    window.addEventListener("storage", syncSupport);
    return () => window.removeEventListener("storage", syncSupport);
  }, []);
  useEffect(() => {
    if (!ready || !authorized || !backendUserId || !isSupabaseConfigured()) return;
    let cancelled = false;
    void fetch("/api/support/messages", { cache: "no-store" }).then(async (response) => {
      if (!response.ok) return;
      const result = await response.json() as { messages?: Array<{ id: string; user_id: string; sender_role: "user" | "admin"; body: string; created_at: string; display_name?: string }> };
      if (cancelled || !result.messages) return;
      const grouped = new Map<string, SupportThread>();
      for (const item of result.messages) {
        const thread = grouped.get(item.user_id) || { id: item.user_id, name: item.display_name || name, email: item.user_id === backendUserId ? accountEmail : "", messages: [] };
        thread.messages.push({ id: item.id, sender: item.sender_role, text: item.body, createdAt: item.created_at });
        grouped.set(item.user_id, thread);
      }
      const remoteThreads = [...grouped.values()];
      if (isAdmin) {
        setSupportThreads(remoteThreads);
        save("hf:support-inbox", remoteThreads);
      } else {
        const ownThread = remoteThreads.find((thread) => thread.id === backendUserId) || { id: backendUserId, name, email: accountEmail, messages: [] };
        setSupportThreads([ownThread]);
        save("hf:support-inbox", [ownThread]);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [ready, authorized, backendUserId, isAdmin, accountEmail, name]);
  useEffect(() => {
    if (!ready || !authorized) return;
    const today = todayKey();
    if (localStorage.getItem("hf:welcome-date") === today) return;
    const isReturning = Boolean(localStorage.getItem("hf:welcome-date"));
    localStorage.setItem("hf:welcome-date", today);
    const nextItems: HealthNotification[] = [
      { id: `welcome-${today}`, title: isReturning ? t(locale, "Welcome back") : t(locale, "Welcome to HealthFlow"), message: `${name} · ${t(locale, "Your wellness space is ready.")}`, icon: "trees", createdAt: new Date().toISOString(), read: false },
      { id: `tip-${today}`, title: t(locale, "A gentle reminder"), message: t(locale, "Log your steps, water, and sleep to see your daily rhythm."), icon: "water", createdAt: new Date().toISOString(), read: false },
    ];
    setNotifications((current) => { const updated = [...nextItems, ...current].slice(0, 40); save("hf:notifications", updated); return updated; });
    setToast(`${t(locale, isReturning ? "Welcome back" : "Welcome to HealthFlow")}, ${name}!`);
  }, [ready, authorized, locale, name]);

  function updateNotifications(updater: (current: HealthNotification[]) => HealthNotification[]) { setNotifications((current) => { const updated = updater(current); save("hf:notifications", updated); return updated; }); }
  async function markNotificationRead(id: string) {
    if (backendUserId && /^[0-9a-f-]{36}$/i.test(id)) {
      const response = await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, read: true }) });
      if (!response.ok) { setToast(t(locale, "Could not update notifications.")); return false; }
    }
    updateNotifications((current) => current.map((item) => item.id === id ? { ...item, read: true } : item));
    return true;
  }
  async function markAllNotificationsRead() {
    const unread = notifications.filter((item) => !item.read);
    const ids = unread.map((item) => item.id).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (backendUserId && ids.length) {
      const response = await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, read: true }) });
      if (!response.ok) { setToast(t(locale, "Could not update notifications.")); return; }
    }
    updateNotifications((current) => current.map((item) => ({ ...item, read: true })));
  }
  async function clearReadNotifications() {
    if (backendUserId) { const response = await fetch("/api/notifications?read=true", { method: "DELETE" }); if (!response.ok) { setToast(t(locale, "Could not clear notifications.")); return; } }
    updateNotifications((current) => current.filter((item) => !item.read));
  }
  async function clearUnreadNotifications() {
    if (backendUserId) { const response = await fetch("/api/notifications?unread=true", { method: "DELETE" }); if (!response.ok) { setToast(t(locale, "Could not clear notifications.")); return; } }
    updateNotifications((current) => current.filter((item) => item.read));
  }
  async function openNotification(item: HealthNotification) { if (!await markNotificationRead(item.id)) return; setSelectedNotification({ ...item, read: true }); setNotificationsOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function addReminder(title: string, message: string, icon: string) {
    const item: HealthNotification = { id: `reminder-${Date.now()}`, title, message, icon, createdAt: new Date().toISOString(), read: false };
    setNotifications((current) => { const updated = [item, ...current].slice(0, 40); save("hf:notifications", updated); return updated; });
    if (backendUserId) void fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: item.id, title, body: message, icon }) }).then(async (response) => { if (!response.ok) throw new Error("Notification sync failed"); const result = await response.json() as { notification?: HealthNotification }; if (!result.notification) return; setNotifications((current) => { const updated = current.map((row) => row.id === item.id ? result.notification! : row); save("hf:notifications", updated); return updated; }); }).catch(() => setToast(t(locale, "Notification saved on this device; server sync failed.")));
    setToast(`${title} · ${message}`);
  }
  async function sendAdminAnnouncement(title: string, message: string): Promise<number | null> {
    const item: HealthNotification = { id: `announcement-${Date.now()}`, title, message, icon: "notifications", createdAt: new Date().toISOString(), read: false };
    if (!backendUserId || !isAdmin) { setToast(locale === "kk" ? "Жіберу үшін Supabase әкімші аккаунтымен кіріңіз." : locale === "ru" ? "Войдите как администратор Supabase, чтобы отправить сообщение." : "Sign in as a Supabase administrator to send this message."); return null; }
    try {
      const response = await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ broadcast: true, client_id: item.id, title, body: message, icon: item.icon }) });
      const result = await response.json() as { sent?: number; error?: string };
      if (!response.ok) throw new Error(result.error || "Notification delivery failed.");
      if (!Number.isInteger(result.sent) || (result.sent || 0) < 1) throw new Error("No registered recipients received this message.");
      setToast(locale === "kk" ? `${result.sent} қолданушыға хабарлама жіберілді.` : locale === "ru" ? `Сообщение отправлено пользователям: ${result.sent}.` : `Message sent to ${result.sent} users.`);
      return result.sent!;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Notification delivery failed.";
      setToast(locale === "kk" ? `Хабарлама жіберілмеді: ${detail}` : locale === "ru" ? `Не удалось отправить сообщение: ${detail}` : `Message could not be sent: ${detail}`);
      return null;
    }
  }
  const supportThreadId = backendUserId || (accountEmail ? accountEmail.toLocaleLowerCase() : "guest:local");
  const currentSupportThread = supportThreads.find((thread) => thread.id === supportThreadId) ?? { id: supportThreadId, name, email: accountEmail, messages: [] };
  async function sendSupportMessage(event: FormEvent) {
    event.preventDefault(); const text = supportDraft.trim(); if (!text || supportSending) return;
    setSupportSending(true);
    try {
    const current = supportThreads.find((thread) => thread.id === supportThreadId) ?? { id: supportThreadId, name, email: accountEmail, messages: [] };
    if (backendUserId) {
      try {
        const response = await fetch("/api/support/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: text }) });
        const result = await response.json() as { message?: { id: string; created_at: string }; error?: string };
        if (!response.ok || !result.message) throw new Error(result.error || "Support message could not be saved.");
        const message: SupportMessage = { id: result.message.id, sender: "user", text, createdAt: result.message.created_at };
        const next = [...supportThreads.filter((thread) => thread.id !== supportThreadId), { ...current, name, email: accountEmail, messages: [...current.messages, message] }];
        setSupportThreads(next); save("hf:support-inbox", next); setSupportDraft(""); setToast(t(locale,"Message sent to admin"));
      } catch (error) { setToast(locale === "kk" ? `Хабарлама Supabase-та сақталмады: ${error instanceof Error ? error.message : "сервер қатесі"}` : locale === "ru" ? `Сообщение не сохранено в Supabase: ${error instanceof Error ? error.message : "ошибка сервера"}` : `Message was not saved to Supabase: ${error instanceof Error ? error.message : "server error"}`); }
      return;
    }
    const message: SupportMessage = { id: `user-${Date.now()}`, sender: "user", text, createdAt: new Date().toISOString() };
    const next = [...supportThreads.filter((thread) => thread.id !== supportThreadId), { ...current, name, email: accountEmail, messages: [...current.messages, message] }];
    setSupportThreads(next); save("hf:support-inbox", next); setSupportDraft(""); setToast(t(locale,"Message sent to admin"));
    } finally { setSupportSending(false); }
  }
  async function replyToSupport(threadId: string, text: string): Promise<boolean> {
    const value = text.trim(); if (!value) return false;
    const current = supportThreads.find((thread) => thread.id === threadId); if (!current) return false;
    if (backendUserId && isAdmin && /^[0-9a-f-]{36}$/i.test(threadId)) {
      try {
        const response = await fetch("/api/support/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: threadId, body: value }) });
        const result = await response.json() as { message?: { id: string; created_at: string }; error?: string };
        if (!response.ok || !result.message) throw new Error(result.error || "Support reply could not be saved.");
        const next = supportThreads.map((thread) => thread.id === threadId ? { ...thread, messages: [...thread.messages, { id: result.message!.id, sender: "admin" as const, text: value, createdAt: result.message!.created_at }] } : thread);
        setSupportThreads(next); save("hf:support-inbox", next); setToast(t(locale,"Admin reply sent")); return true;
      } catch (error) { setToast(locale === "kk" ? `Жауап сақталмады: ${error instanceof Error ? error.message : "сервер қатесі"}` : locale === "ru" ? `Ответ не сохранён: ${error instanceof Error ? error.message : "ошибка сервера"}` : `Reply was not saved: ${error instanceof Error ? error.message : "server error"}`); return false; }
    }
    if (backendUserId && !accountEmail.endsWith("@healthflow.local")) { setToast(locale === "kk" ? "Жауапты сақтау үшін Supabase қолдау чатын ашыңыз." : locale === "ru" ? "Откройте чат Supabase, чтобы сохранить ответ." : "Open the Supabase support conversation to save this reply."); return false; }
    const next = supportThreads.map((thread) => thread.id === threadId ? { ...thread, messages: [...thread.messages, { id: `admin-${Date.now()}`, sender: "admin" as const, text: value, createdAt: new Date().toISOString() }] } : thread);
    setSupportThreads(next); save("hf:support-inbox", next); setToast(t(locale,"Admin reply sent")); return true;
  }

  function changeView(next: HealthView) {
    setView(next);
    setSelectedNotification(null);
    setSelectedFriend(null);
    const href = `/${viewRoutes[next]}`;
    if (pathname !== href) router.push(href, { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function persistDayToBackend(logDate: string, value: DayData) {
    if (!backendUserId || !isSupabaseConfigured()) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) return;
      return fetch("/api/daily-log", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ log_date: logDate, steps: value.steps, water_ml: value.water, sleep_start: value.sleepStart, sleep_end: value.sleepEnd, sleep_logged: value.sleepLogged === true, mood: value.mood, completed_habits: value.completedHabits, planned_activities: value.planned, completed_activities: value.done, care_done: value.careDone, note: value.note }) });
    }).then((response) => { if (response && !response.ok) throw new Error("Daily log was not saved to Supabase."); }).catch(() => setToast(locale === "kk" ? "Күндік жазба Supabase-та сақталмады." : locale === "ru" ? "Дневная запись не сохранена в Supabase." : "Daily log was not saved to Supabase."));
  }
  function updateDay(patch: Partial<DayData>) { const next = { ...day, ...patch }; setDay(next); save(`hf:day:${focusDate}`, next); persistDayToBackend(focusDate, next); }
  function addActivity(activityName: string, minutes = 30) {
    const entry: Activity = { id: `act-${Date.now()}`, name: activityName, date: focusDate, minutes };
    const next: Activity[] = [entry, ...activities].slice(0, 500);
    setActivities(next); save("hf:activity-log", next); setToast(`${activityName} · ${t(locale, "Added to today")}`);
    setActivityTrainingData((current) => [trainingRecordFromDay(entry, day), ...current].slice(0, 500));
    if (!backendUserId) return;
    void fetch("/api/activities", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_activity_id: entry.id, activity_date: entry.date, activity_name: entry.name, duration_minutes: entry.minutes }) })
      .then(async (response) => {
        if (!response.ok) throw new Error("Activity sync failed");
        const result = await response.json() as { activities?: Activity[] };
        const syncedActivity = result.activities?.[0];
        if (!syncedActivity) return;
        setActivities((current) => {
          const synced = current.map((item) => item.id === entry.id ? syncedActivity : item);
          save("hf:activity-log", synced);
          return synced;
        });
        setActivityTrainingData((current) => current.map((item) => item.id === entry.id ? { ...item, ...syncedActivity } : item));
        setActivitiesFromDatabase(true);
      })
      .catch(() => setToast(locale === "kk" ? "Белсенділік құрылғыда сақталды, дерекқорға жіберілмеді." : locale === "ru" ? "Активность сохранена на устройстве, но не отправлена в базу." : "Activity saved on this device but not synced to the database."));
  }
  function planActivity(activityName: string) {
    if (day.planned.includes(activityName)) return;
    updateDay({ planned: [...day.planned, activityName] });
    const date = formatDate(new Date(`${focusDate}T12:00:00`), locale);
    const message = t(locale, "Planned activity reminder").replace("{activity}", t(locale, activityName)).replace("{date}", date);
    addReminder(t(locale, "Activity reminder"), message, "movement");
  }
  function completeActivity(activityName: string) {
    if (day.done.includes(activityName)) return;
    updateDay({ done: [...day.done, activityName] }); addActivity(activityName, activityCatalog.find((item) => item.name === activityName)?.minutes || 30);
  }
  function toggleHabit(id: string) { const next = day.completedHabits.includes(id) ? day.completedHabits.filter((item) => item !== id) : [...day.completedHabits, id]; updateDay({ completedHabits: next }); }
  function addHabit(event: FormEvent) { event.preventDefault(); const title = customHabit.trim(); if (!title) return; const next = [...habits, { id: `habit-${Date.now()}`, title, icon: "trophy" }]; setHabits(next); save("hf:habits", next); setCustomHabit(""); setToast("Әдет қосылды"); if (backendUserId) void patchUserSettings({ habits: next }).catch(() => window.dispatchEvent(new Event("hf:cloud-sync-failed"))); }
  async function persistProfileToBackend(profile: { name: string; city: string; bio: string; instagram: string; tiktok: string; photo?: string; isPublic?: boolean }) {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    const response = await fetch("/api/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ display_name: profile.name, city: profile.city, bio: profile.bio, instagram: profile.instagram, tiktok: profile.tiktok, avatar_data: profile.photo, is_public: profile.isPublic }) });
    if (!response.ok) throw new Error("Profile sync failed");
  }
  async function saveProfile() {
    try {
      if (backendUserId) await persistProfileToBackend({ name, city, bio, instagram, tiktok, photo: profilePhoto, isPublic: profilePublic });
      const ok = saveProfileData({ name, bio, photo: profilePhoto, instagram, tiktok, isPublic: profilePublic });
      setToast(ok ? "Профиль Supabase-та сақталды" : "Сақтау орны толды");
    } catch { setToast(t(locale, "Profile could not be saved to Supabase. Try again.")); }
  }
  async function saveSocialLinks() {
    const nextInstagram = normalizeSocialLink(instagram, "instagram.com");
    const nextTiktok = normalizeSocialLink(tiktok, "tiktok.com");
    if (nextInstagram === null || nextTiktok === null) { setToast(t(locale, "Enter valid Instagram and TikTok URLs")); return; }
    setInstagram(nextInstagram); setTiktok(nextTiktok);
    const ok = saveProfileData({ name, bio, photo: profilePhoto, instagram: nextInstagram, tiktok: nextTiktok, isPublic: profilePublic });
    if (ok && backendUserId) { try { await persistProfileToBackend({ name, city, bio, instagram: nextInstagram, tiktok: nextTiktok, photo: profilePhoto, isPublic: profilePublic }); } catch { setToast(t(locale, "Profile saved on this device; server sync failed.")); return; } }
    setToast(ok ? t(locale, "Social links saved") : t(locale, "Storage is full"));
  }
  function registerProfile(registration: { name: string; email: string; city: string; bio?: string; role?: string; backendUserId?: string }) {
    const nextBio = registration.bio ?? bio;
    const role = registration.backendUserId && registration.role === "admin" ? "admin" : "user";
    const nextProfile = { name: registration.name, bio: nextBio, photo: profilePhoto, isPublic: profilePublic };
    save("hf:account", { email: registration.email, role }); save("hf:guest-access", false); save("hf:profile", nextProfile);
    setBackendUserId(registration.backendUserId || "");
    setName(registration.name); setBio(nextBio); setAccountEmail(registration.email); setIsAdmin(role === "admin"); updateCity(registration.city); setAuthorized(true);
    if (registration.backendUserId) void persistProfileToBackend({ name: registration.name, city: registration.city, bio: nextBio, instagram, tiktok, photo: profilePhoto, isPublic: profilePublic }).catch(() => setToast(t(locale, "Profile saved on this device; server sync failed.")));
  }
  async function continueAsGuest() {
    if (isSupabaseConfigured()) {
      const supabase = createSupabaseBrowserClient();
      if (supabase) {
        try {
          const { data: current } = await supabase.auth.getSession();
          const result = current.session
            ? { data: { user: current.session.user }, error: null }
            : await supabase.auth.signInAnonymously({ options: { data: { display_name: name, city } } });
          if (!result.error && result.data.user) setBackendUserId(result.data.user.id);
          else setToast(t(locale, "Guest mode is local until anonymous Supabase sign-in is enabled."));
        } catch { setToast(t(locale, "Guest mode is local until anonymous Supabase sign-in is enabled.")); }
      }
    }
    save("hf:guest-access", true); setAuthorized(true);
  }
  function signOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) void supabase.auth.signOut().catch(() => {});
    save("hf:account", null); save("hf:guest-access", false);
    setBackendUserId("");
    setActivitiesFromDatabase(false);
    setFriendsConnected(false); setFriends([]); setFriendSearchResults([]);
    setAccountEmail(""); setIsAdmin(false); setAuthorized(false); setSelectedNotification(null);
    router.replace("/");
  }
  function openRegistration() { setAuthorized(false); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function selectLocale(value: Locale) { setLocale(value); save("hf:locale", value); if (backendUserId) void patchUserSettings({ locale: value }).catch(() => window.dispatchEvent(new Event("hf:cloud-sync-failed"))); }
  function selectTheme(value: Theme) { setTheme(value); save("hf:theme", value); if (backendUserId) void patchUserSettings({ theme: value }).catch(() => window.dispatchEvent(new Event("hf:cloud-sync-failed"))); }
  function exportData() {
    const data: Record<string, unknown> = {};
    for (let index = 0; index < localStorage.length; index++) { const key = localStorage.key(index); if (key?.startsWith("hf:") || key?.startsWith("as-menu:")) data[key] = localStorage.getItem(key); }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "healthflow-data.json"; anchor.click(); URL.revokeObjectURL(url); setToast("Деректер жүктелді");
  }
  function chooseProfilePhoto(file?: File) { if (!file) return; if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) { setToast("12 МБ-тан аспайтын суретті таңда"); return; } const reader = new FileReader(); reader.onerror = () => setToast("Суретті оқу мүмкін болмады"); reader.onload = () => { const image = new window.Image(); image.onerror = () => setToast("Бұл суретті ашу мүмкін болмады"); image.onload = () => { const scale = Math.min(1, 560 / Math.max(image.width, image.height)); const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale)); canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height); let value = canvas.toDataURL("image/jpeg", 0.68); if (value.length > 450000) value = canvas.toDataURL("image/jpeg", 0.48); if (value.length > 550000) { setToast("Кішірек сурет таңдап көр"); return; } const ok = saveProfileData({ photo: value }); if (!ok) { setToast("Суретті сақтау орны жеткіліксіз"); return; } setProfilePhoto(value); setToast("Профиль суреті сақталды"); }; image.src = String(reader.result || ""); }; reader.readAsDataURL(file); }
  async function refreshDatabaseFriends() {
    const response = await fetch("/api/friends", { cache: "no-store" });
    if (!response.ok) throw new Error("Friends refresh failed");
    const result = await response.json() as { friends?: Friend[] };
    if (Array.isArray(result.friends)) setFriends(result.friends.filter((friend) => friend.connectionStatus !== "blocked"));
  }
  async function requestFriend(id: string) {
    try { const response = await fetch("/api/friends", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }) }); if (!response.ok) throw new Error("Friend request failed"); setFriendSearchResults((items) => items.map((item) => item.id === id ? { ...item, connectionStatus: "pending", incoming: false } : item)); setToast(locale === "kk" ? "Дос сұрауы жіберілді" : locale === "ru" ? "Запрос в друзья отправлен" : "Friend request sent"); } catch { setToast(locale === "kk" ? "Сұрауды жіберу мүмкін болмады" : locale === "ru" ? "Не удалось отправить запрос" : "Could not send request"); }
  }
  async function acceptFriend(id: string) {
    try { const response = await fetch("/api/friends", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requesterId: id, status: "accepted" }) }); if (!response.ok) throw new Error("Accept failed"); await refreshDatabaseFriends(); setFriendSearchResults((items) => items.map((item) => item.id === id ? { ...item, connectionStatus: "accepted", incoming: true } : item)); } catch { setToast(locale === "kk" ? "Сұрауды қабылдау мүмкін болмады" : locale === "ru" ? "Не удалось принять запрос" : "Could not accept request"); }
  }
  function saveFriendSocialLinks(id: string, values: { instagram: string; tiktok: string }) {
    const instagram = normalizeSocialLink(values.instagram, "instagram.com");
    const tiktok = normalizeSocialLink(values.tiktok, "tiktok.com");
    if (instagram === null || tiktok === null) { setToast(t(locale, "Enter valid Instagram and TikTok URLs")); return false; }
    const next = friends.map((friend) => friend.id === id ? { ...friend, instagram: instagram || undefined, tiktok: tiktok || undefined } : friend);
    setFriends(next); save("hf:friends", next);
    setSelectedFriend(next.find((friend) => friend.id === id) ?? null);
    setToast(t(locale, "Social links saved"));
    return true;
  }
  async function removeFriend(id: string) { if (friendsConnected && /^[0-9a-f-]{36}$/i.test(id)) { try { const response = await fetch(`/api/friends?userId=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error("Remove friend failed"); await refreshDatabaseFriends(); } catch { setToast(locale === "kk" ? "Досты өшіру мүмкін болмады" : locale === "ru" ? "Не удалось удалить друга" : "Could not remove friend"); return; } } else { const next = friends.filter((item) => item.id !== id); setFriends(next); save("hf:friends", next); } setSelectedFriend(null); }
  async function reserve(event: FormEvent) {
    event.preventDefault(); if (!booking || bookingSaving) return;
    const restaurant = restaurantCatalog.find((item) => item.id === booking.id); if (!restaurant) return;
    setBookingSaving(true);
    try {
      if (backendUserId) {
        const clientId = `res-${crypto.randomUUID()}`;
        const response = await fetch("/api/reservations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_id: clientId, place_id: restaurant.id, place_name: restaurant.name, reservation_date: booking.date, reservation_time: booking.time, guest_count: booking.guests, description: restaurant.type }) });
        const result = await response.json() as { reservation?: Reservation; error?: string };
        if (!response.ok || !result.reservation) throw new Error(result.error || "Could not save the booking to Supabase.");
        const next = [result.reservation, ...reservations]; setReservations(next); save("hf:reservations", next); setBooking(null); setToast(t(locale, "Reservation request received.")); return;
      }
      const entry: Reservation = { id: `res-${Date.now()}`, placeId: restaurant.id, place: restaurant.name, date: booking.date, time: booking.time, guests: booking.guests, status: "pending", description: restaurant.type };
      const next = [entry, ...reservations]; setReservations(next); save("hf:reservations", next); setBooking(null); setToast(t(locale, "Reservation request received."));
    } catch (error) { setToast(locale === "kk" ? `Бронь Supabase-та сақталмады: ${error instanceof Error ? error.message : "сервер қатесі"}` : locale === "ru" ? `Бронь не сохранена в Supabase: ${error instanceof Error ? error.message : "ошибка сервера"}` : `Booking was not saved to Supabase: ${error instanceof Error ? error.message : "server error"}`); }
    finally { setBookingSaving(false); }
  }
  async function cancelReservation(id: string) {
    if (backendUserId && /^[0-9a-f-]{36}$/i.test(id)) {
      try { const response = await fetch(`/api/reservations?id=${encodeURIComponent(id)}`, { method: "DELETE" }); if (!response.ok) throw new Error("Cancel failed"); }
      catch { setToast(t(locale, "Could not cancel booking. Refresh and try again.")); return; }
    } else if (backendUserId) { setToast(locale === "kk" ? "Бұл бронь Supabase-та жоқ." : locale === "ru" ? "Этой брони нет в Supabase." : "This booking is not in Supabase."); return; }
    const next = reservations.filter((item) => item.id !== id); setReservations(next); save("hf:reservations", next);
  }
  async function setReservationStatus(id: string, status: "accepted" | "rejected"): Promise<boolean> {
    if (backendUserId) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) { setToast(locale === "kk" ? "Бронь Supabase-та табылмады." : locale === "ru" ? "Бронь не найдена в Supabase." : "Booking was not found in Supabase."); return false; }
      try { const response = await fetch("/api/reservations", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) }); if (!response.ok) throw new Error("Status update failed"); }
      catch { setToast(t(locale, "Booking status could not be saved.")); return false; }
    }
    const next = reservations.map((item) => item.id === id ? { ...item, status } : item); setReservations(next); save("hf:reservations", next); return true;
  }
  function updateCity(value: string) { setCity(value); save("hf:city-name", value); const ids: Record<string,string> = { "Астана":"astana", "Алматы":"almaty", "Шымкент":"shymkent", "Қарағанды":"karaganda" }; const id = ids[value] || value; save("hf:city", id); if (backendUserId) void patchUserSettings({ mapCity: id }).catch(() => window.dispatchEvent(new Event("hf:cloud-sync-failed"))); if (backendUserId) void persistProfileToBackend({ name, city: value, bio, instagram, tiktok, photo: profilePhoto, isPublic: profilePublic }).catch(() => window.dispatchEvent(new Event("hf:cloud-sync-failed"))); }

  const weekActivity = useMemo(() => activities.filter((item) => { const date = new Date(`${item.date}T12:00:00`); const start = new Date(); start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0); return date >= start; }), [activities]);
  const mealsCount = (() => { let count = 0; if (typeof window === "undefined") return count; try { for (let index = 0; index < localStorage.length; index++) { const key = localStorage.key(index); if (key?.startsWith("as-menu:plan:")) { const plan = JSON.parse(localStorage.getItem(key) || "{}"); count += Object.values(plan).reduce((sum: number, dayPlan: unknown) => { if (!dayPlan || typeof dayPlan !== "object") return sum; if ("recipeId" in dayPlan) return sum + 1; return sum + Object.values(dayPlan).filter(Boolean).length; }, 0); } } } catch {} return count; })();
  const visitedCount = (() => { if (typeof window === "undefined") return 0; try { return (JSON.parse(localStorage.getItem("hf:visited") || "[]") as string[]).length; } catch { return 0; } })();
  const activeDateSet = new Set(activities.map((item) => item.date));
  const streak = (() => { const cursor = new Date(); const today = localDayKey(cursor); if (!activeDateSet.has(today)) cursor.setDate(cursor.getDate() - 1); let days = 0; while (activeDateSet.has(localDayKey(cursor))) { days++; cursor.setDate(cursor.getDate() - 1); } return days; })();
  const stats = { activities: activities.length, streak, steps: day.steps, meals: mealsCount, visits: visitedCount, points: activities.length * 80 + Math.floor(day.steps / 100) + mealsCount * 10, activeDays: activeDateSet.size, week: weekActivity.length };
  const navViews = views.filter((item) => item.id !== "support" && (item.id !== "admin" || isAdmin));
  const adminMode = view === "admin" && isAdmin;
  const adminPage = adminPageFromPathname(pathname);
  const unreadCount = notifications.filter((item) => !item.read).length;
  const unreadNotifications = notifications.filter((item) => !item.read);
  const waterGoal = adminSettings.waterGoal, stepGoal = adminSettings.stepGoal, progress = Math.min(100, Math.round(day.steps / stepGoal * 100));

  if (!ready) return <main className="loading-screen"><span className="brand-mark">H</span><p>{t(locale,"HealthFlow жүктелуде…")}</p></main>;
  if (!authorized) return <RegistrationScreen locale={locale} theme={theme} initialName={name} initialCity={city} onLocale={selectLocale} onTheme={selectTheme} onRegister={registerProfile} onContinueAsGuest={continueAsGuest}/>;
  const onAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  if ((isAdmin && !onAdminRoute) || (!isAdmin && onAdminRoute)) return <main className="loading-screen"><span className="brand-mark">H</span><p>{t(locale,"HealthFlow жүктелуде…")}</p></main>;

  return <div className={`health-app ${theme === "dark" ? "theme-dark" : "theme-light"}`} data-theme={theme}>
    <aside className={adminMode ? "sidebar admin-sidebar" : "sidebar"}>
      <Link className="app-brand" href={adminMode ? "/admin" : "/today"}><span className="brand-symbol">H</span><span><b>{adminMode ? t(locale, "Administrator") : "healthflow"}</b><small>{adminMode ? "healthflow" : t(locale,"Move a little each day")}</small></span></Link>
      <div className="sidebar-caption">{t(locale,"MENU")}</div>
      <nav className="side-nav">{adminMode ? adminNavigation.map((item) => { const href = item.id === "overview" ? "/admin" : `/admin/${item.id}`; return <Link key={item.id} href={href} className={adminPage === item.id ? "nav-item active" : "nav-item"} aria-current={adminPage === item.id ? "page" : undefined}><span className="nav-icon"><AppIcon name={item.icon}/></span><span>{adminNavigationLabel(locale, item)}</span></Link>; }) : navViews.map((item) => <Link key={item.id} href={`/${viewRoutes[item.id]}`} className={view === item.id ? "nav-item active" : "nav-item"} aria-current={view === item.id ? "page" : undefined}><span className="nav-icon"><AppIcon name={item.icon}/></span><span>{t(locale, item.label)}</span>{item.id === "friends" && <small>{friends.length}</small>}</Link>)}</nav>
      <div className="sidebar-bottom">
        {adminMode ? <div className="admin-sidebar-identity"><span className="avatar"><AppIcon name="settings"/></span><span><b>{t(locale, "Administrator")}</b><small>{accountEmail}</small></span></div> : <><div className="sidebar-profile-actions">
          <Link className={view === "profile" ? "mini-profile active" : "mini-profile"} href="/profile" aria-current={view === "profile" ? "page" : undefined} aria-label={t(locale, "Profile")}><span className="avatar" style={profilePhoto ? { backgroundImage: "url(" + profilePhoto + ")" } : undefined}>{profilePhoto ? "" : initials(name)}</span><span><b>{name}</b><small>{t(locale,city)}</small></span></Link>
        </div>
        <small className="sidebar-local">{t(locale, "Demo data stays in this browser")}</small></>}
      </div>
    </aside>
    <main className="main-area"><header className="app-topbar"><div className="mobile-brand"><span className="brand-symbol">H</span><b>healthflow</b></div><div className="date-line"><span className="live-dot"/>{formatDate(new Date(`${focusDate}T12:00:00`), locale)}</div><div className="topbar-actions">{!adminMode && <div className="notifications-anchor"><button className={notificationsOpen?"notification-bell active":"notification-bell"} onClick={()=>setNotificationsOpen((open)=>!open)} aria-label={unreadCount > 0 ? t(locale,"Notifications") + ": " + unreadCount + " " + t(locale,"unread") : t(locale,"Notifications")} aria-expanded={notificationsOpen}><AppIcon name="notifications"/>{unreadCount > 0 && <span className="notification-count" aria-live="polite">{unreadCount > 99 ? "99+" : unreadCount}</span>}</button>{notificationsOpen&&<section className="notifications-menu" aria-label={t(locale,"Notifications")}><header><div><b>{t(locale,"Notifications")}</b><small>{unreadCount} {t(locale,"unread")}</small></div><button className="icon-button" onClick={()=>setNotificationsOpen(false)} aria-label={t(locale,"Close")}><AppIcon name="close"/></button></header><div className="notification-list">{unreadNotifications.length?unreadNotifications.map((item)=><button key={item.id} className="notification-item unread" aria-label={`${item.title}. ${t(locale,"Unread notification")}. ${item.message}`} onClick={()=>openNotification(item)}><span><AppIcon name={item.icon}/></span><span><b>{localizeStoredText(locale,item.title)}<i className="notification-unread-dot" aria-hidden="true"/></b><small>{localizeStoredText(locale,item.message)}</small><time>{new Date(item.createdAt).toLocaleString(locale === "kk" ? "kk-KZ" : locale === "ru" ? "ru-RU" : "en-US",{dateStyle:"medium",timeStyle:"short"})}</time></span></button>):<div className="notifications-empty"><AppIcon name="notifications"/><b>{t(locale,"No unread messages")}</b><small>{t(locale,"New messages will appear here.")}</small></div>}</div>{unreadNotifications.length>0&&<footer><button onClick={markAllNotificationsRead}>{t(locale,"Mark all read")}</button><button onClick={clearUnreadNotifications}>{t(locale,"Clear all")}</button></footer>}</section>}</div>}<span className={adminMode ? "top-avatar admin-top-avatar" : "top-avatar"} aria-label={adminMode ? t(locale, "Administrator") : t(locale, "Profile")}>{adminMode ? <AppIcon name="settings"/> : profilePhoto ? <Image src={profilePhoto} alt="" width={34} height={34} unoptimized/> : initials(name)}</span><button className="button secondary small top-sign-out" onClick={signOut} aria-label={t(locale, "Sign out")} title={t(locale, "Sign out")}><AppIcon name="logout"/><span>{t(locale, "Sign out")}</span></button></div></header>
      <nav className={adminMode ? "mobile-nav admin-mobile-nav" : "mobile-nav"}>{adminMode ? adminNavigation.map((item) => <Link key={item.id} href={item.id === "overview" ? "/admin" : `/admin/${item.id}`} className={adminPage === item.id ? "mobile-nav-item active" : "mobile-nav-item"} aria-current={adminPage === item.id ? "page" : undefined}><span><AppIcon name={item.icon}/></span>{adminNavigationLabel(locale, item)}</Link>) : navViews.map((item) => <Link key={item.id} href={`/${viewRoutes[item.id]}`} className={view === item.id ? "mobile-nav-item active" : "mobile-nav-item"} aria-current={view === item.id ? "page" : undefined}><span><AppIcon name={item.icon}/></span>{t(locale, item.label)}</Link>)}</nav>
      {pathname === "/profile/edit" ? <div className="content-wrap"><ProfileEditPage locale={locale} name={name} email={accountEmail} bio={bio} city={city} photo={profilePhoto} instagram={instagram} tiktok={tiktok} isPublic={profilePublic} setIsPublic={setProfilePublic} setName={setName} setBio={setBio} setCity={updateCity} setInstagram={setInstagram} setTiktok={setTiktok} onPhoto={chooseProfilePhoto} onSave={saveProfile} onSaveSocial={saveSocialLinks}/></div> : selectedNotification ? <div className="content-wrap"><NotificationDetailPage locale={locale} notification={{...selectedNotification,title:localizeStoredText(locale,selectedNotification.title),message:localizeStoredText(locale,selectedNotification.message)}} onBack={() => setSelectedNotification(null)}/></div> : <>
<div className="content-wrap">{view === "today" && <TodayView locale={locale} name={name} day={day} habits={habits} stepInput={stepInput} setStepInput={setStepInput} onDate={setFocusDate} onHabit={toggleHabit} onWater={() => updateDay({ water: Math.max(0, day.water + 200) })} onSteps={() => { const parsed = Math.max(0, Math.min(100000, Number(stepInput) || 0)); updateDay({ steps: parsed }); setToast("Қадам саны сақталды"); }} onHabitAdd={addHabit} customHabit={customHabit} setCustomHabit={setCustomHabit} onMove={planActivity} onNavigate={changeView} progress={progress} waterGoal={waterGoal} stepGoal={stepGoal} activityCatalog={activityCatalog} catalogStatus={catalogStatus}/>}</div>
      <div className="content-wrap">{view === "planning" && <PlanningView locale={locale} focusDate={focusDate} onDate={setFocusDate} day={day} onPlan={planActivity} onDone={completeActivity} onNavigate={changeView} activityCatalog={activityCatalog}/>}</div>
      {view === "nutrition" && <div className="content-wrap nutrition-wrap"><PageIntro eyebrow={t(locale,"Nutrition")} title={t(locale,"Nutrition")} subtitle={t(locale,"Plan monthly meals, track calories and portions, and calculate groceries automatically.")}/><Board locale={locale} recipes={mealCatalog} onPlanChange={persistMealPlanToBackend} onMealPlanned={({name,slot,day,month})=>{const date=new Date(`${month}-${String(day).padStart(2,"0")}T12:00:00`);const message=t(locale,"Planned meal reminder").replace("{meal}",name).replace("{slot}",t(locale,slot)).replace("{date}",formatDate(date,locale));addReminder(t(locale,"Meal reminder"),message,"bowl");}}/></div>}
      <div className="content-wrap">{view === "movement" && <MovementView locale={locale} planned={day.planned} done={day.done} activities={activities} trainingData={activityTrainingData} activityContext={{ date: focusDate, steps: day.steps, sleepStart: day.sleepLogged ? day.sleepStart : "", sleepEnd: day.sleepLogged ? day.sleepEnd : "", mood: day.mood } satisfies ActivityContext} activitiesFromDatabase={activitiesFromDatabase} customWorkout={customWorkout} setCustomWorkout={setCustomWorkout} onPlan={planActivity} onDone={completeActivity} onNavigate={changeView} activityCatalog={activityCatalog} catalogStatus={catalogStatus}/>}</div>
      <div className="content-wrap">{view === "care" && <CareView locale={locale} day={day} focusDate={focusDate} onDate={setFocusDate} onDay={updateDay} monthlyLogs={monthlyHealthData?.month === focusDate.slice(0, 7) ? monthlyHealthData.logs : undefined}/>}</div>
      {view === "progress" && <div className="content-wrap"><PageIntro eyebrow={t(locale,"Progress")} title={t(locale,"Progress")} subtitle={t(locale,"Small consistent steps are the beginning of big changes.")}/><ProgressView locale={locale} stats={stats} focusDate={focusDate} onNavigate={changeView} recipes={mealCatalog} monthlyData={monthlyHealthData?.month === focusDate.slice(0, 7) ? monthlyHealthData : undefined}/><AchievementGrid locale={locale} stats={stats}/></div>}
      {view === "notifications" && <div className="content-wrap"><NotificationsView locale={locale} notifications={notifications} onOpen={openNotification} onClear={clearReadNotifications}/></div>}
      {view === "support" && <div className="content-wrap"><SupportPage locale={locale} name={name} email={accountEmail} thread={currentSupportThread} draft={supportDraft} setDraft={setSupportDraft} onSend={sendSupportMessage} connected={Boolean(backendUserId)} sending={supportSending}/></div>}
      {view === "community" && <div className="content-wrap">{adminSettings.communityEnabled ? <><PageIntro eyebrow={t(locale,"Community")} title={t(locale,"Community")} subtitle={t(locale,"Share photos, support one another, and celebrate small wins.")}/><CommunityFeed locale={locale} author={name}/></> : <section className="panel"><h2>{t(locale,"Community")}</h2><p>{t(locale,"Community posting is disabled by an administrator.")}</p></section>}</div>}
      <div className="content-wrap">{view === "friends" && <FriendsView locale={locale} friends={friends} selected={selectedFriend} query={friendQuery} setQuery={setFriendQuery} onSelect={setSelectedFriend} onRemove={removeFriend} onSaveLinks={saveFriendSocialLinks} databaseConnected={friendsConnected} searchResults={friendSearchResults} onRequest={requestFriend} onAccept={acceptFriend}/>}</div>
      <div className="content-wrap">{view === "restaurants" && <RestaurantView locale={locale} restaurants={restaurantCatalog} reservations={reservations} booking={booking} setBooking={setBooking} onReserve={reserve} onCancel={cancelReservation} saving={bookingSaving}/>}</div>
      <div className="content-wrap">{view === "profile" && <ProfileView locale={locale} theme={theme} name={name} email={accountEmail} bio={bio} city={city} photo={profilePhoto} instagram={instagram} tiktok={tiktok} setInstagram={setInstagram} setTiktok={setTiktok} stats={stats} setName={setName} setBio={setBio} setCity={updateCity} onPhoto={chooseProfilePhoto} onSave={saveProfile} onSaveSocial={saveSocialLinks} onLocale={selectLocale} onTheme={selectTheme} onExport={exportData} onRegistration={openRegistration} onSignOut={signOut} onNavigate={changeView} isAdmin={isAdmin}/>}</div>
      <div className="content-wrap">{view === "admin" && isAdmin && <AdminView page={adminPage} locale={locale} email={accountEmail} name={name} threads={supportThreads} reservations={reservations} onReply={replyToSupport} onReservationStatus={setReservationStatus} onBroadcast={sendAdminAnnouncement} onExport={exportData} onSettingsSave={setAdminSettings}/>}</div></>}<SupportBot locale={locale} name={name}/>{toast && <div className="toast-message" role="status">✓ {toast}</div>}
    </main>
  </div>;
}
