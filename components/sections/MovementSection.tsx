import type { FormEvent } from "react";
import AppIcon from "@/components/AppIcon";
import { PageIntro } from "@/components/sections/PageIntro";
import { workoutLibrary } from "@/lib/healthflow-app";
import type { Activity } from "@/lib/healthflow-types";
import { recommendActivity, type ActivityContext, type ActivityTrainingRecord } from "@/lib/activity-recommender";
import { t, type HealthView, type Locale } from "@/lib/healthflow";

export function MovementView({
  locale, planned, done, activities, trainingData, activityContext, activitiesFromDatabase, customWorkout,
  setCustomWorkout, onPlan, onDone, onNavigate,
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
        <span className="panel-icon"><AppIcon name={workoutLibrary.find((item) => item.name === recommendation.activityName)?.icon || "movement"}/></span>
        <div><b>{t(locale, recommendation.activityName)}</b><small>{text("Соңғы белсенділіктеріңе сай таңдалды", "Подобрано по твоим последним занятиям", "Picked to match your recent activities")}</small></div>
        <button className="button primary small" type="button" onClick={() => onPlan(recommendation.activityName)} disabled={planned.includes(recommendation.activityName)}>{planned.includes(recommendation.activityName) ? text("Жоспарда бар", "Уже в плане", "Already planned") : text("Жоспарға қосу", "Добавить в план", "Add to plan")}</button>
      </div> : <div className="ml-recommendation-empty">
        <span className="panel-icon"><AppIcon name="chart"/></span>
        <p>{text("Жеке ұсыныс алу үшін әртүрлі жаттығуларды бірнеше рет белгілеп көр.", "Чтобы получить личный совет, отметь несколько разных занятий.", "Mark a few different activities to get a suggestion tailored to you.")}</p>
      </div>}
    </section>

    <div className="section-row">
      <div><span className="eyebrow">{t(locale, "Choose your pace")}</span><h2>{t(locale, "Activities")}</h2></div>
      <button className="text-button" onClick={() => onNavigate("planning")}>{t(locale, "Open plan")} <AppIcon name="↗"/></button>
    </div>
    <div className="workout-grid">
      {workoutLibrary.map((item) => <article className="workout-card" key={item.name}>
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
