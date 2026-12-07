import type { FormEvent } from "react";
import AppIcon from "@/components/AppIcon";
import { PageIntro } from "@/components/sections/PageIntro";
import type { Activity, ActivityCatalogItem } from "@/lib/healthflow-types";
import { recommendActivity, type ActivityContext, type ActivityTrainingRecord } from "@/lib/activity-recommender";
import { t, type HealthView, type Locale } from "@/lib/healthflow";
import { useWellnessPreferences } from "@/lib/wellness-preferences";

export function MovementView({
  locale, planned, done, activities, trainingData, activityContext, activitiesFromDatabase, customWorkout,
  setCustomWorkout, onPlan, onDone, onNavigate, activityCatalog, catalogStatus,
}: {
  locale: Locale;
  planned: string[];
  done: string[];
  activities: Activity[];
  trainingData: ActivityTrainingRecord[];
  activityContext: ActivityContext;
  activitiesFromDatabase: boolean;
  customWorkout: string;
  setCustomWorkout: (value: string) => void;
  onPlan: (name: string) => void;
  onDone: (name: string) => void;
  onNavigate: (view: HealthView) => void;
  activityCatalog: ActivityCatalogItem[];
  catalogStatus: "loading" | "ready" | "error";
}) {
  function addCustom(event: FormEvent) {
    event.preventDefault();
    const name = customWorkout.trim();
    if (!name) return;
    onPlan(name);
    setCustomWorkout("");
  }

  const history = activities.slice(0, 8);
  const recommendation = recommendActivity(trainingData, activityContext, done);
  const wellness = useWellnessPreferences();
  const orderedWorkoutLibrary = [...activityCatalog].sort((left, right) => wellness.activityLevel === "light" ? left.minutes - right.minutes : wellness.activityLevel === "active" ? right.minutes - left.minutes : 0);
  const text = (kk: string, ru: string, en: string) => locale === "kk" ? kk : locale === "ru" ? ru : en;

  return <>
    <PageIntro eyebrow={t(locale, "Movement")} title={t(locale, "Movement library")} subtitle={t(locale, "Choose a movement style that feels good to you today.")}/>
    <section className="movement-hero">
      <div>
        <span className="eyebrow">{t(locale, "A little movement")}</span>
        <h2>{t(locale, "There is no one right way to move.")}</h2>
        <p>{t(locale, "Start small. Choose an activity that feels good in your body today.")}</p>
        <button className="button primary" onClick={() => onNavigate("planning")}>{t(locale, "Open monthly plan")} <AppIcon name="↗"/></button>
      </div>
      <span><AppIcon name="movement"/></span>
    </section>

    <p className="inline-message wellness-level-note">{wellness.activityLevel === "light" ? text("Жеңіл деңгей таңдалды: қысқа жаттығулар алдымен көрсетіледі.", "Выбран лёгкий уровень: сначала показаны короткие занятия.", "Light level selected: shorter activities appear first.") : wellness.activityLevel === "active" ? text("Белсенді деңгей таңдалды: ұзақ жаттығулар алдымен көрсетіледі.", "Выбран активный уровень: сначала показаны более длительные занятия.", "Active level selected: longer activities appear first.") : text("Орташа деңгей таңдалды: жаттығулар әдеттегі ретпен көрсетіледі.", "Выбран средний уровень: занятия показаны в обычном порядке.", "Moderate level selected: activities use the standard order.")}</p>

    <section className="panel ml-recommendation-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{text("САҒАН АРНАЛҒАН", "ДЛЯ ТЕБЯ", "FOR YOU")}</span>
          <h2>{text("Бүгінгі ұсыныс", "Совет на сегодня", "Today’s suggestion")}</h2>
          <p>{text("Күнделікті әдеттеріңе қарай ұсынылған белсенділік.", "Подходящее занятие с учётом твоих привычек.", "An activity suggestion based on your routine.")}</p>
        </div>
        <span className="status-chip">{text("Жеке ұсыныс", "Персональный совет", "Personal suggestion")}</span>
      </div>
      {recommendation.status === "ready" ? <div className="ml-recommendation-result">
        <span className="panel-icon"><AppIcon name={activityCatalog.find((item) => item.name === recommendation.activityName)?.icon || "movement"}/></span>
        <div><b>{t(locale, recommendation.activityName)}</b><small>{text("Соңғы белсенділіктеріңе сай таңдалды", "Подобрано по твоим последним занятиям", "Picked to match your recent activities")}</small></div>
        <button className="button primary small" type="button" onClick={() => onPlan(recommendation.activityName)} disabled={planned.includes(recommendation.activityName)}>{planned.includes(recommendation.activityName) ? text("Жоспарда бар", "Уже в плане", "Already planned") : text("Жоспарға қосу", "Добавить в план", "Add to plan")}</button>
      </div> : <div className="ml-recommendation-empty">
        <span className="panel-icon"><AppIcon name="chart"/></span>
        <div className="ml-recommendation-progress">
          <b>{text("Дерек жиналып жатыр", "Собираем данные", "Collecting activity data")}</b>
          <small>{text(`Аяқталған жаттығу: ${recommendation.sampleCount}/3 · түрі: ${recommendation.activityKinds}/2`, `Завершено занятий: ${recommendation.sampleCount}/3 · вида: ${recommendation.activityKinds}/2`, `Completed activities: ${recommendation.sampleCount}/3 · types: ${recommendation.activityKinds}/2`)}</small>
          <p>{text("Жаттығуды жоспарға қосып, орындаған соң «Орындалды» деп белгіле. Кемінде 3 аяқталған жаттығудың 2 түрі болғанда, ұсыныс қадам, ұйқы, көңіл күй және аптаның күніне қарай есептеледі.", "Добавь занятие в план и после выполнения нажми «Выполнено». Когда будет минимум 3 завершённых занятия двух видов, совет будет учитывать шаги, сон, настроение и день недели.", "Add an activity to your plan and mark it complete afterward. With at least 3 completed sessions across 2 activity types, the suggestion uses steps, sleep, mood, and weekday.")}</p>
          <button className="button secondary small" type="button" onClick={() => onNavigate("planning")}>{text("Жоспарға өту", "Перейти к плану", "Go to plan")}</button>
        </div>
      </div>}
    </section>

    <div className="section-row">
      <div><span className="eyebrow">{t(locale, "Choose your pace")}</span><h2>{t(locale, "Activities")}</h2></div>
      <button className="text-button" onClick={() => onNavigate("planning")}>{t(locale, "Open plan")} <AppIcon name="↗"/></button>
    </div>
    {!activityCatalog.length && <p className="inline-message" role="status">{catalogStatus === "loading" ? text("Белсенділіктер жүктеліп жатыр…", "Загружаем активности…", "Loading activities…") : text("Белсенділік тізімін Supabase-тан жүктеу мүмкін болмады. Каталог миграциясын тексер.", "Не удалось загрузить активности из Supabase. Проверь миграцию каталога.", "Could not load activities from Supabase. Check the catalog migration.")}</p>}
    <div className="workout-grid">
      {orderedWorkoutLibrary.map((item) => <article className="workout-card" key={item.name}>
        <span className="workout-art"><AppIcon name={item.icon}/></span>
        <small>{t(locale, item.type)}</small>
        <h3>{t(locale, item.name)}</h3>
        <p>{item.minutes} {t(locale, "minutes")} · {t(locale, "Beginner friendly")}</p>
        {planned.includes(item.name)
          ? done.includes(item.name)
            ? <span className="status-chip done-chip">✓ {t(locale, "Complete")}</span>
            : <button className="button primary full-width" onClick={() => onDone(item.name)}>{t(locale, "Mark complete")}</button>
          : <button className="button secondary full-width" onClick={() => onPlan(item.name)}>＋ {t(locale, "Add to plan")}</button>}
      </article>)}
    </div>

    <section className="panel activity-history-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">{text("ЖАТТЫҒУ ТАРИХЫ", "ИСТОРИЯ ЗАНЯТИЙ", "ACTIVITY HISTORY")}</span>
          <h2>{text("Орындалған белсенділіктер", "Выполненные занятия", "Completed activities")}</h2>
          <p>{text("Белгілеген жаттығуларың осы жерде сақталады.", "Отмеченные занятия сохраняются здесь.", "Your completed activities are saved here.")}</p>
        </div>
        <span className="status-chip">{activitiesFromDatabase ? text("Сақталды", "Сохранено", "Saved") : text("Құрылғыда сақталған", "Сохранено на устройстве", "Saved on this device")}</span>
      </div>
      {history.length ? <div className="activity-history-list">
        {history.map((item) => <article key={item.id}>
          <span className="panel-icon"><AppIcon name="movement"/></span>
          <div><b>{t(locale, item.name)}</b><small>{item.date} · {item.minutes} {t(locale, "minutes")}</small></div>
          <span className="status-chip done-chip">✓ {t(locale, "Complete")}</span>
        </article>)}
      </div> : <div className="empty-state">
        <span><AppIcon name="movement"/></span>
        <b>{text("Әзірге аяқталған белсенділік жоқ", "Пока нет выполненных занятий", "No completed activities yet")}</b>
        <p>{text("Жоспардағы жаттығуды орындадым деп белгіле — ол осында көрінеді.", "Отметь выполненное занятие в плане — оно появится здесь.", "Mark a planned activity complete and it will appear here.")}</p>
      </div>}
    </section>

    <section className="panel custom-activity">
      <div><span className="eyebrow">{t(locale, "Your own activity")}</span><h3>{t(locale, "Add another activity")}</h3><p>{t(locale, "Save your own idea in today’s plan.")}</p></div>
      <form className="add-inline-form" onSubmit={addCustom}>
        <input value={customWorkout} onChange={(event) => setCustomWorkout(event.target.value)} placeholder={t(locale, "Activity name")} maxLength={60}/>
        <button className="button primary small" type="submit">＋ {t(locale, "Add to plan")}</button>
      </form>
    </section>
  </>;
}
