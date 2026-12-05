/**
 * A random UUID v4 for clientRequestId (makes retried field actions idempotent on the server).
 * crypto.randomUUID() only exists in secure contexts (HTTPS or localhost); a phone opening the app
 * over plain http on the LAN would not have it, so fall back to crypto.getRandomValues().
 */
export function newUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40; // version 4
  b[8] = (b[8]! & 0x3f) | 0x80; // variant
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
