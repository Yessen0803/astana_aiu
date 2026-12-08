"use client";

import { useSyncExternalStore } from "react";
import { patchUserSettings } from "@/lib/user-settings";

export type ActivityLevel = "light" | "moderate" | "active";
export type WellnessSettings = {
  goals: string[];
  activityLevel: ActivityLevel;
  vegetarian: boolean;
  lactoseFree: boolean;
  allergies: string;
};

export const WELLNESS_STORAGE_KEY = "hf:wellness-settings";
export const DEFAULT_WELLNESS_SETTINGS: WellnessSettings = {
  goals: [],
  activityLevel: "moderate",
  vegetarian: false,
  lactoseFree: false,
  allergies: "",
};
const DEFAULT_SNAPSHOT = JSON.stringify(DEFAULT_WELLNESS_SETTINGS);

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("hf:wellness-preferences-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("hf:wellness-preferences-change", callback);
  };
}

function getSnapshot() {
  try { return localStorage.getItem(WELLNESS_STORAGE_KEY) || DEFAULT_SNAPSHOT; }
  catch { return DEFAULT_SNAPSHOT; }
}

function parseSnapshot(snapshot: string): WellnessSettings {
  try {
    const parsed = JSON.parse(snapshot) as Partial<WellnessSettings>;
    return {
      goals: Array.isArray(parsed.goals) ? parsed.goals.filter((goal) => typeof goal === "string") : [],
      activityLevel: parsed.activityLevel === "light" || parsed.activityLevel === "active" ? parsed.activityLevel : "moderate",
      vegetarian: Boolean(parsed.vegetarian),
      lactoseFree: Boolean(parsed.lactoseFree),
      allergies: typeof parsed.allergies === "string" ? parsed.allergies : "",
    };
  } catch { return DEFAULT_WELLNESS_SETTINGS; }
}

export function useWellnessPreferences() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_SNAPSHOT);
  return parseSnapshot(snapshot);
}

export async function saveWellnessPreferences(settings: WellnessSettings) {
  try {
    localStorage.setItem(WELLNESS_STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new Event("hf:wellness-preferences-change"));
    const synced = await patchUserSettings({ wellness: settings });
    return Boolean(synced);
  } catch { return false; }
}
