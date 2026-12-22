import assert from "node:assert/strict";
import test from "node:test";
import { expandedAfterCompletionChange, isExerciseOpen } from "../lib/exercise-disclosure";

test("card is open while not completed and closed once completed", () => {
  assert.equal(isExerciseOpen(null, false), true);
  assert.equal(isExerciseOpen(null, true), false);
});

test("ticking Completato closes the card and unticking opens it", () => {
  assert.equal(expandedAfterCompletionChange(true), false);
  assert.equal(expandedAfterCompletionChange(false), true);
});

test("the user's explicit choice overrides the completion default", () => {
  assert.equal(isExerciseOpen(true, true), true, "reopened completed card stays open");
  assert.equal(isExerciseOpen(false, false), false, "closed unfinished card stays closed");
});
