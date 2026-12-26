export function uid(): string {
  const cr: Crypto = globalThis.crypto;
  if (typeof cr.randomUUID === 'function') return cr.randomUUID();
  const b = new Uint8Array(16);
  cr.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export const nowIso = () => new Date().toISOString();
