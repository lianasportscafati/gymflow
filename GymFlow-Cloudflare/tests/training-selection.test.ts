import assert from "node:assert/strict";
import test from "node:test";
import { parseSelection, restoreSelection } from "../lib/training-selection";

const plans = [{ id: 1, archived: false }, { id: 2, archived: false }];
const weeks = [
  { id: 12, planId: 1, position: 2, completed: false },
  { id: 11, planId: 1, position: 1, completed: false },
  { id: 21, planId: 2, position: 1, completed: false },
];
const workouts = [
  { id: 112, weekId: 11, position: 2, completed: false },
  { id: 111, weekId: 11, position: 1, completed: false },
  { id: 121, weekId: 12, position: 1, completed: false },
  { id: 211, weekId: 21, position: 1, completed: false },
];

test("refresh preserves the selected plan, week and workout", () => {
  const saved = { planId: 1, weekId: 11, workoutId: 112 };
  assert.deepEqual(restoreSelection(plans, weeks, workouts, saved), saved);
});
test("completed week resumes at first unfinished week and its workout", () => {
  const changed = weeks.map((week) => ({ ...week, completed: week.id === 11 }));
  assert.deepEqual(restoreSelection(plans, changed, workouts, { planId: 1, weekId: 11, workoutId: 112 }),
    { planId: 1, weekId: 12, workoutId: 121 });
});
test("completed workout resumes at first unfinished workout in the same week", () => {
  const changed = workouts.map((workout) => ({ ...workout, completed: workout.id === 111 }));
  assert.deepEqual(restoreSelection(plans, weeks, changed, { planId: 1, weekId: 11, workoutId: 111 }),
    { planId: 1, weekId: 11, workoutId: 112 });
});
test("deleted or foreign selections cannot cross plan and week boundaries", () => {
  assert.deepEqual(restoreSelection(plans, weeks, workouts, { planId: 1, weekId: 21, workoutId: 211 }),
    { planId: 1, weekId: 11, workoutId: 111 });
  assert.deepEqual(restoreSelection(plans, weeks, workouts, { planId: 1, weekId: 11, workoutId: 999 }),
    { planId: 1, weekId: 11, workoutId: 111 });
});
test("all completed retains the saved selection for consultation", () => {
  assert.deepEqual(restoreSelection(plans, weeks.map((w) => ({ ...w, completed: true })), workouts.map((w) => ({ ...w, completed: true })),
    { planId: 1, weekId: 12, workoutId: 121 }), { planId: 1, weekId: 12, workoutId: 121 });
});
test("no saved selection uses the only active plan and position order", () => {
  assert.deepEqual(restoreSelection(plans.slice(0, 1), weeks, workouts, parseSelection(null)),
    { planId: 1, weekId: 11, workoutId: 111 });
  assert.deepEqual(restoreSelection(plans, weeks, workouts, parseSelection(null)),
    { planId: null, weekId: null, workoutId: null });
});
test("archived selections remain available even when completed", () => {
  assert.deepEqual(restoreSelection([{ id: 1, archived: true }], weeks.map((w) => ({ ...w, completed: true })), workouts,
    { planId: 1, weekId: 12, workoutId: 121 }), { planId: 1, weekId: 12, workoutId: 121 });
});
test("invalid storage and empty or removed data safely fall back", () => {
  for (const raw of ["broken", "null", "[]", '{"planId":"1","weekId":-1,"workoutId":1.5}']) {
    assert.deepEqual(parseSelection(raw), { planId: null, weekId: null, workoutId: null });
  }
  assert.deepEqual(restoreSelection([], [], [], { planId: 999, weekId: 11, workoutId: 111 }),
    { planId: null, weekId: null, workoutId: null });
  assert.deepEqual(restoreSelection(plans.slice(0, 1), [], [], parseSelection(null)),
    { planId: 1, weekId: null, workoutId: null });
});
