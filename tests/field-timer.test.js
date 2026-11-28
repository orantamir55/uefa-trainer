import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTimer, createTimerState, tickTimerState, startTimerState,
  stopTimerState, plusOneMinuteState, runTicks,
} from '../js/field-timer.js';

describe('field timer fake clock', () => {
  it('formats mm:ss', () => {
    assert.equal(formatTimer(75), '01:15');
    assert.equal(formatTimer(0), '00:00');
    assert.equal(formatTimer(3600), '60:00');
  });

  it('ticks down and alerts at zero', () => {
    let s = startTimerState(createTimerState({ seconds: 3 }));
    s = runTicks(s, 5);
    assert.equal(s.timerSec, 0);
    assert.equal(s.timerDone, true);
    assert.equal(s.timerRunning, false);
    assert.equal(s.alertCount, 1);
    assert.equal(s.justFinished, true);
  });

  it('stop pauses; plus one minute extends and clears done', () => {
    let s = startTimerState(createTimerState({ seconds: 2 }));
    s = tickTimerState(s);
    s = stopTimerState(s);
    assert.equal(s.timerRunning, false);
    assert.equal(s.timerSec, 1);
    s = runTicks(s, 3);
    assert.equal(s.timerSec, 1, 'stopped timer does not tick');
    s = plusOneMinuteState({ ...s, timerSec: 0, timerDone: true });
    assert.equal(s.timerSec, 60);
    assert.equal(s.timerDone, false);
  });
});
