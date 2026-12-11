/**
 * Today's date in the USER's time zone, as YYYY-MM-DD (the format of <input type="date">).
 * Browser-only on purpose: the server runs in UTC and would be a day behind in the morning
 * in Malaysia. Call it in event handlers, not during render.
 */
export function localToday() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
