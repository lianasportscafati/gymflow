export type TrainingSelection = { planId: number | null; weekId: number | null; workoutId: number | null };
type Plan = { id: number; archived: boolean };
type Week = { id: number; planId: number; position: number; completed: boolean };
type Workout = { id: number; weekId: number; position: number; completed: boolean };

export const selectionKey = "gymflow-training-selection-v1";

export function parseSelection(raw: string | null): TrainingSelection {
  const empty = { planId: null, weekId: null, workoutId: null };
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    if (!value || typeof value !== "object" || Array.isArray(value)) return empty;
    const record = value as Record<string, unknown>;
    const id = (key: string) => typeof record[key] === "number" && Number.isSafeInteger(record[key]) && Number(record[key]) > 0 ? Number(record[key]) : null;
    return { planId: id("planId"), weekId: id("weekId"), workoutId: id("workoutId") };
  } catch { return empty; }
}

// Completed entries remain manually selectable. This fallback applies only on reload.
function resume<T extends { id: number; completed: boolean; position: number }>(items: T[], savedId: number | null, archived: boolean) {
  const ordered = [...items].sort((a, b) => a.position - b.position || a.id - b.id);
  const saved = ordered.find((item) => item.id === savedId);
  return (saved && (archived || !saved.completed) ? saved : undefined)
    ?? (!archived ? ordered.find((item) => !item.completed) : undefined)
    ?? saved ?? ordered[0] ?? null;
}

export function restoreSelection(plans: Plan[], weeks: Week[], workouts: Workout[], saved: TrainingSelection): TrainingSelection {
  const available = plans.filter((plan) => !plan.archived);
  const plan = plans.find((item) => item.id === saved.planId) ?? (available.length === 1 ? available[0] : null);
  if (!plan) return { planId: null, weekId: null, workoutId: null };
  const week = resume(weeks.filter((item) => item.planId === plan.id), saved.weekId, plan.archived);
  const workout = resume(workouts.filter((item) => item.weekId === week?.id), saved.workoutId, plan.archived);
  return { planId: plan.id, weekId: week?.id ?? null, workoutId: workout?.id ?? null };
}
