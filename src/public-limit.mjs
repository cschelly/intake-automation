// A bounded process-wide budget for a small portfolio demo, not an IP identity system.
let windowStart = Date.now();
let count = 0;
export function allowPublicRequest(now = Date.now()) {
  if (now - windowStart >= 60000) { windowStart = now; count = 0; }
  return ++count <= 120;
}
