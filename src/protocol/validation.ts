export class ValidationError extends Error {
  constructor() { super('INVALID_MESSAGE'); this.name = 'ValidationError'; }
}
export function requireValid(condition: unknown): asserts condition {
  if (!condition) throw new ValidationError();
}
export const uint = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
export const positive = (value: unknown): value is number => uint(value) && value > 0;
export const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{21}[AQgw]$/.test(value);
export const capability = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value);
export const digest = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const palette = (value: unknown): value is number => uint(value) && value < 8;
export function record(value: unknown, keys: readonly string[]): asserts value is Record<string, unknown> {
  requireValid(value !== null && typeof value === 'object' && !Array.isArray(value));
  const proto: unknown = Object.getPrototypeOf(value);
  requireValid(proto === Object.prototype || proto === null);
  const own = Reflect.ownKeys(value);
  requireValid(own.length === keys.length && own.every(key => typeof key === 'string' && keys.includes(key)));
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    requireValid(descriptor && 'value' in descriptor && descriptor.enumerable);
  }
}
export function randomId(bytes: 16 | 32 = 16): string {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function utf8Length(text: string, maximum = Number.MAX_SAFE_INTEGER): number {
  requireValid(text.length <= maximum);
  let size = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) size++;
    else if (c < 0x800) size += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      const low = text.charCodeAt(++i);
      requireValid(low >= 0xdc00 && low <= 0xdfff); size += 4;
    } else { requireValid(c < 0xdc00 || c > 0xdfff); size += 3; }
    requireValid(size <= maximum);
  }
  return size;
}
export interface JsonLimits { bytes: number; depth: number; tokens: number; properties: number; keyLength: number; stringLength: number; integerTokens?: boolean }
export function parseBoundedJson(text: string, limits: JsonLimits): unknown {
  utf8Length(text, limits.bytes);
  const stack: { kind: '{' | '['; keys: Set<string> }[] = [];
  let tokens = 0;
  for (let i = 0; i < text.length;) {
    const c = text[i]!;
    if (/[ \r\n\t]/.test(c)) { i++; continue; }
    requireValid(++tokens <= limits.tokens);
    if (c === '{' || c === '[') {
      requireValid(stack.length < limits.depth);
      stack.push({ kind: c, keys: new Set() }); i++; continue;
    }
    if (c === '}' || c === ']') {
      const frame = stack.pop(); requireValid(frame && frame.kind === (c === '}' ? '{' : '[')); i++; continue;
    }
    if (c === ',' || c === ':') { i++; continue; }
    if (c === '"') {
      const start = i++;
      let length = 0;
      let closed = false;
      for (; i < text.length; i++) {
        const ch = text[i]!;
        if (ch === '"') { i++; closed = true; break; }
        requireValid(ch.charCodeAt(0) >= 32);
        if (ch === '\\') {
          const escape = text[++i]; requireValid(escape && '"\\/bfnrtu'.includes(escape));
          if (escape === 'u') { requireValid(/^[a-fA-F0-9]{4}$/.test(text.slice(i + 1, i + 5))); i += 4; }
        }
        requireValid(++length <= limits.stringLength);
      }
      requireValid(closed);
      let look = i; while (look < text.length && /[ \r\n\t]/.test(text[look]!)) look++;
      if (text[look] === ':') {
        const frame = stack.at(-1); requireValid(frame?.kind === '{');
        requireValid(length <= limits.keyLength && i - start <= limits.keyLength * 6 + 2);
        let key: unknown;
        try { key = JSON.parse(text.slice(start, i)); } catch { throw new ValidationError(); }
        requireValid(typeof key === 'string' && /^[\x20-\x7e]*$/.test(key));
        requireValid(!frame.keys.has(key) && frame.keys.size < limits.properties);
        frame.keys.add(key);
      }
      continue;
    }
    const start = i;
    while (i < text.length && !/[\s,\[\]{}:]/.test(text[i]!)) i++;
    requireValid(i > start);
    const token = text.slice(start, i);
    requireValid(token === 'true' || token === 'false' || token === 'null' ||
      (limits.integerTokens ? /^(0|[1-9][0-9]*)$/.test(token) : /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/.test(token)));
  }
  requireValid(stack.length === 0);
  try { return JSON.parse(text) as unknown; } catch { throw new ValidationError(); }
}
