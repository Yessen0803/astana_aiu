"use client";

import { useEffect, useState } from "react";
import type { Locale } from "@/lib/healthflow";

type Meal = { id: string; meal_slot: "breakfast" | "lunch" | "dinner" | null; name: string; localized_names: { kk?: string; ru?: string; en?: string } | null; calories_per_serving: number; is_active: boolean };
type FormState = { slot: "breakfast" | "lunch" | "dinner"; nameKk: string; nameRu: string; nameEn: string; calories: string };
const emptyForm: FormState = { slot: "breakfast", nameKk: "", nameRu: "", nameEn: "", calories: "" };
const text: Record<Locale, Record<string, string>> = {
  kk: { title: "Тағамдарды басқару", intro: "Тағам қосыңыз немесе атауын өзгертіңіз. Өзгерістер барлық қолданушыға бірден көрінеді.", add: "Тағам қосу", edit: "Тағамды өзгерту", slot: "Қабылдау уақыты", breakfast: "Таңғы ас", lunch: "Түскі ас", dinner: "Кешкі ас", kk: "Қазақша атауы", ru: "Орысша атауы (міндетті емес)", en: "Ағылшынша атауы (міндетті емес)", calories: "Бір үлестегі калория (ккал)", save: "Сақтау", saving: "Сақталуда…", cancel: "Болдырмау", loading: "Тағамдар жүктелуде…", failed: "Тағамдар жүктелмеді. Supabase қосылымын және әкімші рөлін тексеріңіз.", nameRequired: "Кемінде бір тілде тағам атауын жазыңыз.", saved: "Тағам Supabase базасына сақталды.", saveFailed: "Тағам базасына сақталмады.", empty: "Әзірге тағам жоқ.", active: "Қосулы", inactive: "Жасырылған" },
  ru: { title: "Управление блюдами", intro: "Добавляйте блюда и меняйте их названия. Изменения сразу видны всем пользователям.", add: "Добавить блюдо", edit: "Изменить блюдо", slot: "Приём пищи", breakfast: "Завтрак", lunch: "Обед", dinner: "Ужин", kk: "Название на казахском", ru: "Название на русском (необязательно)", en: "Название на английском (необязательно)", calories: "Калорийность порции (ккал)", save: "Сохранить", saving: "Сохранение…", cancel: "Отмена", loading: "Загрузка блюд…", failed: "Не удалось загрузить блюда. Проверьте подключение Supabase и роль администратора.", nameRequired: "Введите название блюда хотя бы на одном языке.", saved: "Блюдо сохранено в Supabase.", saveFailed: "Не удалось сохранить блюдо в базу данных.", empty: "Блюд пока нет.", active: "Активно", inactive: "Скрыто" },
  en: { title: "Manage meals", intro: "Add meals or change their names. Updates become visible to all users.", add: "Add meal", edit: "Edit meal", slot: "Meal time", breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", kk: "Kazakh name", ru: "Russian name (optional)", en: "English name (optional)", calories: "Calories per serving (kcal)", save: "Save", saving: "Saving…", cancel: "Cancel", loading: "Loading meals…", failed: "Could not load meals. Check Supabase and the administrator role.", nameRequired: "Enter a meal name in at least one language.", saved: "Meal saved to Supabase.", saveFailed: "Could not save the meal to the database.", empty: "No meals yet.", active: "Active", inactive: "Hidden" },
};
const slots = ["breakfast", "lunch", "dinner"] as const;

export default function AdminMealsPage({ locale }: { locale: Locale }) {
  const words = text[locale];
  const [meals, setMeals] = useState<Meal[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadMeals() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/meals", { cache: "no-store" });
      const result = await response.json().catch(() => ({})) as { meals?: Meal[]; error?: string };
      if (!response.ok) throw new Error(result.error || words.failed);
      setMeals(result.meals || []);
    } catch (error) { setMessage(error instanceof Error ? error.message : words.failed); }
    finally { setLoading(false); }
  }
  useEffect(() => { void loadMeals(); }, []);

  function startEdit(meal: Meal) {
    setEditing(meal.id);
    setForm({ slot: meal.meal_slot || "breakfast", nameKk: meal.localized_names?.kk || meal.name, nameRu: meal.localized_names?.ru || "", nameEn: meal.localized_names?.en || "", calories: String(meal.calories_per_serving) });
    setMessage("");
  }
  function startAdd() { setEditing("new"); setForm(emptyForm); setMessage(""); }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setMessage("");
    if (![form.nameKk, form.nameRu, form.nameEn].some((name) => name.trim())) {
      setMessage(words.nameRequired);
      return;
    }
    let response: Response;
    let result: { meal?: Meal; error?: string };
    setSaving(true);
    try {
      response = await fetch("/api/admin/meals", { method: editing === "new" ? "POST" : "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(editing !== "new" ? { id: editing } : {}), ...form, calories: Number(form.calories) }) });
      result = await response.json().catch(() => ({})) as { meal?: Meal; error?: string };
    } catch {
      setMessage(words.saveFailed);
      return;
    } finally {
      setSaving(false);
    }
    if (!response.ok || !result.meal) { setMessage(result.error || words.saveFailed); return; }
    setMeals((current) => editing === "new" ? [...current, result.meal!] : current.map((meal) => meal.id === editing ? result.meal! : meal));
    setEditing(null); setForm(emptyForm); setMessage(words.saved);
    window.dispatchEvent(new Event("healthflow:catalog-updated"));
  }

  return <section className="panel admin-meals-panel">
    <div className="panel-heading"><div><span className="eyebrow">{words.title}</span><h2>{words.title}</h2><p>{words.intro}</p></div><button className="button primary" type="button" onClick={startAdd}>{words.add}</button></div>
    {message && <p className="inline-message" role={message === words.saved ? "status" : "alert"}>{message}</p>}
    {editing !== null && <form className="admin-meal-form" onSubmit={submit}>
      <div className="admin-meal-form-heading"><h3>{editing === "new" ? words.add : words.edit}</h3><button className="text-button" type="button" onClick={() => setEditing(null)} disabled={saving}>{words.cancel}</button></div>
      <label>{words.slot}<select value={form.slot} onChange={(event) => setForm((current) => ({ ...current, slot: event.target.value as FormState["slot"] }))}>{slots.map((slot) => <option key={slot} value={slot}>{words[slot]}</option>)}</select></label>
      {(["kk", "ru", "en"] as const).map((language) => { const key = language === "kk" ? "nameKk" : language === "ru" ? "nameRu" : "nameEn"; return <label key={language}>{words[language]}<input maxLength={160} value={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}/></label>; })}
      <label>{words.calories}<input required type="number" min="0" max="10000" step="1" value={form.calories} onChange={(event) => setForm((current) => ({ ...current, calories: event.target.value }))}/></label>
      <button className="button primary" type="submit" disabled={saving}>{saving ? words.saving : words.save}</button>
    </form>}
    {loading ? <div className="empty-state">{words.loading}</div> : meals.length === 0 ? <div className="empty-state">{words.empty}</div> : <div className="admin-meal-list">{meals.map((meal) => <article className="admin-meal-row" key={meal.id}>
      <div className="admin-meal-info"><b>{meal.localized_names?.[locale] || meal.name}</b><small>{meal.meal_slot ? words[meal.meal_slot] : "—"} · {meal.calories_per_serving} kcal · {meal.is_active ? words.active : words.inactive}</small><small>{meal.localized_names?.kk || ""} · {meal.localized_names?.ru || ""} · {meal.localized_names?.en || ""}</small></div>
      <button className="button secondary" type="button" onClick={() => startEdit(meal)}>{words.edit}</button>
    </article>)}</div>}
  </section>;
}
