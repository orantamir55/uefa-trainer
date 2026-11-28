/** The coach's last plan, kept on this device only (for «חזרה לאימון הקודם»). */
const LAST_KEY = 'soccer-trainer-last-plan';
export function saveLastPlan(session) {
  try { localStorage.setItem(LAST_KEY, JSON.stringify(session)); } catch {}
}
export function loadLastPlan() {
  try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch { return null; }
}
