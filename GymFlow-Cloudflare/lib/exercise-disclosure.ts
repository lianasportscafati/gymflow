// Open/closed state of an exercise card.
// `expanded` is null until the user acts; then it holds their explicit choice.
export function isExerciseOpen(expanded: boolean | null, completed: boolean): boolean {
  return expanded ?? !completed;
}

// Checking "Completato" closes the card; unchecking it opens the card again.
export function expandedAfterCompletionChange(checked: boolean): boolean {
  return !checked;
}
