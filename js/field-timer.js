/** Pure field-mode timer helpers — injectable ticker for tests. */

export function formatTimer(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function createTimerState({ seconds = 60, running = false } = {}) {
  return {
    timerSec: seconds,
    timerRunning: !!running,
    timerDone: false,
    justFinished: false,
    alertCount: 0,
  };
}

/** Advance one second. Used by the live interval and by tests with a fake clock. */
export function tickTimerState(state) {
  if (!state?.timerRunning) return { ...state, justFinished: false };
  const sec = Math.max(0, (state.timerSec || 0) - 1);
  if (sec === 0) {
    return {
      ...state,
      timerSec: 0,
      timerRunning: false,
      timerDone: true,
      justFinished: true,
      alertCount: (state.alertCount || 0) + 1,
    };
  }
  return { ...state, timerSec: sec, justFinished: false, timerDone: false };
}

export function startTimerState(state) {
  if (state?.timerRunning) return { ...state, justFinished: false };
  return { ...state, timerRunning: true, timerDone: false, justFinished: false };
}

export function stopTimerState(state) {
  return { ...state, timerRunning: false, justFinished: false };
}

export function plusOneMinuteState(state) {
  return {
    ...state,
    timerSec: (state.timerSec || 0) + 60,
    timerDone: false,
    justFinished: false,
  };
}

/**
 * Drive N ticks with an injectable stepper (fake clock).
 * `step()` is called after each tick so tests can assert intermediate values.
 */
export function runTicks(state, n, { onTick } = {}) {
  let s = state;
  for (let i = 0; i < n; i++) {
    s = tickTimerState(s);
    if (onTick) onTick(s, i);
    if (s.justFinished) break;
  }
  return s;
}
