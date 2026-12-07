import type { Activity, DayData } from "@/lib/healthflow-types";

export type ActivityTrainingRecord = Activity & {
  steps: number;
  sleepStart: string;
  sleepEnd: string;
  mood: string;
};

export type ActivityContext = Pick<ActivityTrainingRecord, "date" | "steps" | "sleepStart" | "sleepEnd" | "mood">;

export type ActivityRecommendation =
  | { status: "collecting"; sampleCount: number; activityKinds: number }
  | { status: "ready"; activityName: string; voteShare: number; neighbors: number };

export function trainingRecordFromDay(activity: Activity, day: DayData): ActivityTrainingRecord {
  return {
    ...activity,
    steps: day.steps,
    sleepStart: day.sleepLogged ? day.sleepStart : "",
    sleepEnd: day.sleepLogged ? day.sleepEnd : "",
    mood: day.mood,
  };
}

function sleepHours(start: string, end: string) {
  if (!start || !end || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return 0;
  const [startHour, startMinute] = start.split(":").map(Number);
  const [endHour, endMinute] = end.split(":").map(Number);
  let minutes = endHour * 60 + endMinute - startHour * 60 - startMinute;
  if (minutes < 0) minutes += 24 * 60;
  return minutes > 0 ? minutes / 12 / 60 : 0;
}

function moodScore(value: string) {
  if (value.includes("good")) return 1;
  if (value.includes("normal")) return 0.75;
  if (value.includes("neutral")) return 0.5;
  if (value.includes("tired")) return 0.25;
  if (value.includes("hard")) return 0;
  return 0.5;
}

function features(item: ActivityContext) {
  const weekday = new Date(`${item.date}T12:00:00`).getDay();
  return [
    Math.min(1, Math.max(0, item.steps) / 20000),
    Math.min(1, sleepHours(item.sleepStart, item.sleepEnd)),
    moodScore(item.mood.toLowerCase()),
    weekday / 6,
  ];
}

function distance(left: number[], right: number[]) {
  const weekdayDelta = Math.abs(left[3] - right[3]);
  const cyclicWeekdayDelta = Math.min(weekdayDelta, 1 - weekdayDelta);
  return Math.sqrt(
    (left[0] - right[0]) ** 2 +
    (left[1] - right[1]) ** 2 +
    (left[2] - right[2]) ** 2 +
    cyclicWeekdayDelta ** 2,
  );
}

/** Predicts the next activity with weighted K nearest neighbors over the user's own log. */
export function recommendActivity(
  records: ActivityTrainingRecord[],
  context: ActivityContext,
  completedToday: string[] = [],
): ActivityRecommendation {
  const examples = records.filter((record) => record.name.trim() && record.date);
  const distinctActivities = new Set(examples.map((record) => record.name));
  if (examples.length < 3 || distinctActivities.size < 2) {
    return { status: "collecting", sampleCount: examples.length, activityKinds: distinctActivities.size };
  }

  const target = features(context);
  const candidates = examples
    .filter((record) => !completedToday.includes(record.name))
    .map((record) => ({ name: record.name, distance: distance(target, features(record)) }))
    .sort((a, b) => a.distance - b.distance);
  const usable = candidates.length ? candidates : examples.map((record) => ({ name: record.name, distance: distance(target, features(record)) })).sort((a, b) => a.distance - b.distance);
  const neighbors = usable.slice(0, Math.min(5, Math.max(3, Math.round(Math.sqrt(examples.length)))));
  const weights = new Map<string, number>();
  let totalWeight = 0;
  for (const neighbor of neighbors) {
    const weight = 1 / (neighbor.distance + 0.1);
    totalWeight += weight;
    weights.set(neighbor.name, (weights.get(neighbor.name) || 0) + weight);
  }
  const [activityName, winningWeight] = [...weights.entries()].sort((a, b) => b[1] - a[1])[0];
  return { status: "ready", activityName, voteShare: totalWeight ? winningWeight / totalWeight : 0, neighbors: neighbors.length };
}
