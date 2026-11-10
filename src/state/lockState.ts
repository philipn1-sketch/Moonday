/**
 * Whether Moonday is covered by its lock right now, for the few things that live outside the cover:
 * a link or a Watch tap that wants to change her log waits here until it is her.
 */
let locked = false;
let waiting: (() => void)[] = [];

export function setLocked(next: boolean): void {
  locked = next;
  if (!next) {
    const run = waiting;
    waiting = [];
    run.forEach((f) => f());
  }
}

export const isLocked = (): boolean => locked;

/** Runs now when Moonday is open to her, or as soon as she unlocks it. */
export function whenUnlocked(f: () => void): void {
  if (locked) waiting.push(f);
  else f();
}
