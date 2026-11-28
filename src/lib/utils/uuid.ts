/**
 * Generates a deterministic RFC-4122 v4-compatible UUID string from a namespace and slug.
 * Shared across local catalog fallbacks, server game engine, and PostgreSQL seed scripts
 * so every entity (clubs, players, cards, quiz questions, quiz options) has identical IDs.
 */
export function deterministicUuid(prefix: string, slug: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x517cc1b7;
  let h4 = 0x27d4eb2f;
  const input = `${prefix}:${slug}`;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (ch * 31 + i), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (ch + 17 * i), 0x165667b1) >>> 0;
  }
  const hex1 = h1.toString(16).padStart(8, "0");
  const hex2 = h2.toString(16).padStart(8, "0");
  const hex3 = h3.toString(16).padStart(8, "0");
  const hex4 = h4.toString(16).padStart(8, "0");
  return `${hex1}-${hex2.slice(0, 4)}-4${hex2.slice(5, 8)}-8${hex3.slice(1, 4)}-${hex3.slice(4, 8)}${hex4}`;
}
