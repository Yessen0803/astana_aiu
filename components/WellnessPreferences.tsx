"use client";

import { useState } from "react";
import type { Locale } from "@/lib/healthflow";
import { saveWellnessPreferences, useWellnessPreferences, type ActivityLevel } from "@/lib/wellness-preferences";

const copy = {
  kk: {
    eyebrow: "ЖЕКЕ БАПТАУ",
    title: "Мақсаттар мен қалаулар",
    intro: "Өзіңе маңызды әдеттер мен тағам шектеулерін таңда. Баптаулар аккаунтыңда сақталады.",
    goals: "Негізгі мақсаттар",
    goalOptions: ["Көбірек қозғалу", "Теңгерімді тамақтану", "Ұйқы режимін реттеу", "Су ішуді бақылау", "Күтім әдетін қалыптастыру"],
    level: "Белсенділік деңгейі",
    levels: { light: "Жеңіл", moderate: "Орташа", active: "Белсенді" },
    food: "Тамақтану қалауы",
    vegetarian: "Вегетариандық тағамдар",
    lactoseFree: "Лактозасыз тағамдар",
    allergies: "Аллергия немесе шектейтін өнімдер",
    allergyPlaceholder: "Мысалы: жаңғақ, сүт, жұмыртқа",
    save: "Supabase аккаунтында автоматты сақталады",
    saved: "Қалауларың сақталды",
    error: "Supabase-қа сақтау мүмкін болмады. Аккаунтқа кіріп, қайта көр.",
    private: "Бұл мәліметтер профильде жарияланбайды.",
  },
  ru: {
    eyebrow: "ПЕРСОНАЛЬНЫЕ НАСТРОЙКИ",
    title: "Цели и предпочтения",
    intro: "Выбери важные привычки и пищевые ограничения. Настройки хранятся в твоём аккаунте.",
    goals: "Основные цели",
    goalOptions: ["Больше двигаться", "Сбалансированно питаться", "Наладить режим сна", "Следить за водой", "Сформировать привычку ухода"],
    level: "Уровень активности",
    levels: { light: "Лёгкий", moderate: "Средний", active: "Активный" },
    food: "Пищевые предпочтения",
    vegetarian: "Вегетарианское питание",
    lactoseFree: "Без лактозы",
    allergies: "Аллергии или продукты-ограничения",
    allergyPlaceholder: "Например: орехи, молоко, яйца",
    save: "Автоматически сохраняется в Supabase",
    saved: "Предпочтения сохранены",
    error: "Не удалось сохранить в Supabase. Войди в аккаунт и повтори попытку.",
    private: "Эти данные не публикуются в профиле.",
  },
  en: {
    eyebrow: "PERSONAL SETTINGS",
    title: "Goals and preferences",
    intro: "Choose the habits and food restrictions that matter to you. Settings are saved to your account.",
    goals: "Main goals",
    goalOptions: ["Move more", "Eat balanced meals", "Improve sleep routine", "Track water intake", "Build a care routine"],
    level: "Activity level",
    levels: { light: "Light", moderate: "Moderate", active: "Active" },
    food: "Food preferences",
    vegetarian: "Vegetarian meals",
    lactoseFree: "Lactose-free meals",
    allergies: "Allergies or foods to avoid",
    allergyPlaceholder: "For example: nuts, milk, eggs",
    save: "Automatically saved to Supabase",
    saved: "Preferences saved",
    error: "Could not save to Supabase. Sign in and try again.",
    private: "These details are not shown on your profile.",
  },
} as const;

const goalIds = ["movement", "balanced-food", "sleep", "water", "care"];

export default function WellnessPreferences({ locale }: { locale: Locale }) {
  const labels = copy[locale];
  const settings = useWellnessPreferences();
  const [status, setStatus] = useState("");

  async function updateSettings(patch: Partial<typeof settings>) {
    const next = { ...settings, ...patch };
    setStatus("…");
    setStatus(await saveWellnessPreferences(next) ? labels.saved : labels.error);
  }

  function toggleGoal(goal: string) {
    updateSettings({ goals: settings.goals.includes(goal) ? settings.goals.filter((item) => item !== goal) : [...settings.goals, goal] });
  }

  return (
    <section className="panel wellness-preferences">
      <div className="panel-heading">
        <div><span className="eyebrow">{labels.eyebrow}</span><h2>{labels.title}</h2></div>
        <span className="panel-icon" aria-hidden="true">✦</span>
      </div>
      <p className="wellness-preferences-intro">{labels.intro}</p>
      <div className="wellness-preferences-form">
        <fieldset className="wellness-fieldset">
          <legend>{labels.goals}</legend>
          <div className="wellness-option-grid">
            {labels.goalOptions.map((label, index) => {
              const id = goalIds[index];
              return <label className="wellness-check" key={id}>
                <input type="checkbox" checked={settings.goals.includes(id)} onChange={() => toggleGoal(id)}/>
                <span>{label}</span>
              </label>;
            })}
          </div>
        </fieldset>
        <label className="wellness-control">
          <span>{labels.level}</span>
          <select value={settings.activityLevel} onChange={(event) => updateSettings({ activityLevel: event.target.value as ActivityLevel })}>
            <option value="light">{labels.levels.light}</option>
            <option value="moderate">{labels.levels.moderate}</option>
            <option value="active">{labels.levels.active}</option>
          </select>
        </label>
        <fieldset className="wellness-fieldset">
          <legend>{labels.food}</legend>
          <div className="wellness-option-grid">
            <label className="wellness-check"><input type="checkbox" checked={settings.vegetarian} onChange={(event) => updateSettings({ vegetarian: event.target.checked })}/><span>{labels.vegetarian}</span></label>
            <label className="wellness-check"><input type="checkbox" checked={settings.lactoseFree} onChange={(event) => updateSettings({ lactoseFree: event.target.checked })}/><span>{labels.lactoseFree}</span></label>
          </div>
        </fieldset>
        <label className="wellness-control">
          <span>{labels.allergies}</span>
          <input value={settings.allergies} onChange={(event) => updateSettings({ allergies: event.target.value })} placeholder={labels.allergyPlaceholder} maxLength={240}/>
        </label>
        <div className="wellness-preferences-footer">
          <small>{labels.private}</small>
          <span className="wellness-autosave">{labels.save}</span>
        </div>
        <p className={status === labels.error ? "wellness-save-status error" : "wellness-save-status"} role="status" aria-live="polite">{status}</p>
      </div>
    </section>
  );
}
