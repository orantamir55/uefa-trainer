/**
 * Release gates (single switch for the captain).
 * wave2Gate — PTP plans built from the wave-2 library (U9–U12):
 *   'off'     (v2.4 default, Oran 20.11.2026) → youth PTP sessions are open: always a full 7-block plan, no preview label.
 *   'preview' → the same plan with a small label «תצוגה מקדימה, עדיין לא אושרה».
 *   'hard'    → (v2.1 behaviour) only Oran's approved session-001 is shown below U13 (other topics get it as the nearest topic).
 * In EVERY mode a coach request always returns a full session (v2.4): a message alone is never an output.
 * Wave 1 (approved 13.11.2026): the 18 sessions = the 17 four-part 11v11 sessions + Oran's session-001.
 */
export const RELEASE_CONFIG = Object.freeze({ wave2Gate: 'off' });
export const PREVIEW_LABEL = Object.freeze({ he: 'תצוגה מקדימה, עדיין לא אושרה', en: 'Preview – not yet approved' });
