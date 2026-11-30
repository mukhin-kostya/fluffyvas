export type Id = string;
export type Token = string;
export type Hash = string;
export type U53 = number;
export type Positive = number;
export type Wall = number;
export type Pixels = string;
export type Cell = [
    index: number,
    color: number
];
export type Cells = Cell[];
export interface Checkpoint {
    revision: U53;
    hash: Hash;
}
export interface GridState extends Checkpoint {
    pixels: Pixels;
}
export const ERROR_CODES = ['INVALID_INPUT', 'INVITATION_UNAVAILABLE', 'SELF_JOIN', 'ALREADY_ACTIVE',
    'ATTEMPT_SUPERSEDED', 'ROOM_UNAVAILABLE', 'PROTOCOL_VIOLATION', 'STATE_MISMATCH', 'RATE_LIMITED',
    'CAPACITY_REACHED', 'STORAGE_FAILED', 'SERVICE_UNAVAILABLE', 'PARTNER_UNAVAILABLE', 'TIMEOUT', 'OUTCOME_UNKNOWN', 'CLOCK_UNSAFE'] as const;
export type ErrorCode = typeof ERROR_CODES[number];
export class ServiceFault extends Error {
    constructor(readonly code: ErrorCode) { super(code); this.name = 'ServiceFault'; }
}
export function requireValue(value: unknown, code: ErrorCode = 'INVALID_INPUT'): asserts value {
    if (!value)
        throw new ServiceFault(code);
}
export const isId = (v: unknown): v is Id => typeof v === 'string' && /^[A-Za-z0-9_-]{21}[AQgw]$/.test(v);
export const isToken = (v: unknown): v is Token => typeof v === 'string' && /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(v);
export const isHash = (v: unknown): v is Hash => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
export const isUint = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
export const isPositive = (v: unknown): v is number => isUint(v) && v > 0;
export function utf8Size(text: string, max = 16384): number {
    requireValue(text.length <= max);
    let size = 0;
    for (let i = 0; i < text.length; i++) {
        const ch = text.charCodeAt(i);
        if (ch < 128)
            size++;
        else if (ch < 2048)
            size += 2;
        else if (ch >= 0xd800 && ch <= 0xdbff) {
            const low = text.charCodeAt(++i);
            requireValue(low >= 0xdc00 && low <= 0xdfff);
            size += 4;
        }
        else {
            requireValue(ch < 0xdc00 || ch > 0xdfff);
            size += 3;
        }
        requireValue(size <= max);
    }
    return size;
}
export function exact(value: unknown, keys: readonly string[]): asserts value is Record<string, unknown> {
    requireValue(value !== null && typeof value === 'object' && !Array.isArray(value));
    requireValue(Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
    const own = Reflect.ownKeys(value);
    requireValue(own.length === keys.length && own.every(k => typeof k === 'string' && keys.includes(k)));
    for (const key of keys) {
        const d = Object.getOwnPropertyDescriptor(value, key);
        requireValue(d && 'value' in d && d.enumerable);
    }
}
export function boundedValue(value: unknown, maxBytes = 16384): number {
    let count = 0;
    const path = new Set<object>();
    function visit(v: unknown, depth: number, key: string): void {
        requireValue(++count <= 2048 && depth <= 8);
        if (typeof v === 'string') {
            utf8Size(v, key === 'pixels' || key === 'confirmedPixels' ? 4096 : 256);
            return;
        }
        if (v === null || typeof v === 'boolean')
            return;
        if (typeof v === 'number') {
            requireValue(Number.isFinite(v));
            return;
        }
        requireValue(typeof v === 'object' && v !== null && !path.has(v));
        path.add(v);
        if (Array.isArray(v)) {
            requireValue(v.length <= 128 && Reflect.ownKeys(v).length === v.length + 1 && Object.getPrototypeOf(v) === Array.prototype);
            for (let i = 0; i < v.length; i++) {
                const d = Object.getOwnPropertyDescriptor(v, String(i));
                requireValue(d && 'value' in d);
                visit(d.value, depth + 1, '');
            }
        }
        else {
            const keys = Reflect.ownKeys(v);
            requireValue(keys.length <= 24 && keys.every(k => typeof k === 'string'));
            exact(v, keys as string[]);
            for (const k of keys as string[]) {
                requireValue(!['__proto__', 'prototype', 'constructor'].includes(k));
                utf8Size(k, 256);
                visit(v[k], depth + 1, k);
            }
        }
        path.delete(v);
    }
    visit(value, 1, '');
    return utf8Size(JSON.stringify(value), maxBytes);
}
export function parseJson(text: string): unknown {
    utf8Size(text);
    let tokens = 0;
    const stack: {
        kind: string;
        keys: Set<string>;
    }[] = [];
    for (let i = 0; i < text.length;) {
        const c = text[i]!;
        if (/[ \t\r\n]/.test(c)) {
            i++;
            continue;
        }
        requireValue(++tokens <= 8192);
        if (c === '{' || c === '[') {
            requireValue(stack.length < 8);
            stack.push({ kind: c, keys: new Set() });
            i++;
            continue;
        }
        if (c === '}' || c === ']') {
            requireValue(stack.pop()?.kind === (c === '}' ? '{' : '['));
            i++;
            continue;
        }
        if (c === ',' || c === ':') {
            i++;
            continue;
        }
        if (c === '"') {
            const start = i++;
            let closed = false;
            for (; i < text.length; i++) {
                const ch = text[i]!;
                requireValue(ch.charCodeAt(0) >= 32);
                if (ch === '"') {
                    i++;
                    closed = true;
                    break;
                }
                if (ch === '\\') {
                    const e = text[++i];
                    requireValue(e && '"\\/bfnrtu'.includes(e));
                    if (e === 'u') {
                        requireValue(/^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5)));
                        i += 4;
                    }
                }
                requireValue(i - start <= 24576);
            }
            requireValue(closed);
            let look = i;
            while (/[ \t\r\n]/.test(text[look] ?? '!'))
                look++;
            if (text[look] === ':') {
                const current = stack.at(-1);
                requireValue(current?.kind === '{');
                let key: unknown;
                try {
                    key = JSON.parse(text.slice(start, i));
                }
                catch {
                    throw new ServiceFault('INVALID_INPUT');
                }
                requireValue(typeof key === 'string' && !current.keys.has(key) && current.keys.size < 24);
                current.keys.add(key);
            }
            continue;
        }
        const start = i;
        while (i < text.length && !/[\s,\[\]{}:]/.test(text[i]!))
            i++;
        const token = text.slice(start, i);
        requireValue(i > start && (token === 'true' || token === 'false' || token === 'null' || (/^(0|[1-9][0-9]*)$/.test(token) && Number.isSafeInteger(Number(token)))));
    }
    requireValue(stack.length === 0);
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    }
    catch {
        throw new ServiceFault('INVALID_INPUT');
    }
    boundedValue(parsed);
    return parsed;
}
export function parseInvitation(text: string): {
    roomId: Id;
    secret: Token;
} {
    utf8Size(text, 256);
    const match = /^FV2:([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(text.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, ''));
    requireValue(match && isId(match[1]) && isToken(match[2]), 'INVITATION_UNAVAILABLE');
    return { roomId: match[1], secret: match[2] };
}
export type Schema<T> = (value: unknown) => T;
export type Infer<S> = S extends Schema<infer T> ? T : never;
export const scalar = <T>(predicate: (value: unknown) => value is T): Schema<T> => value => { requireValue(predicate(value)); return value; };
export const identifier = scalar(isId), capability = scalar(isToken), hash = scalar(isHash), uint = scalar(isUint), positive = scalar(isPositive);
export const bool: Schema<boolean> = scalar((v): v is boolean => typeof v === 'boolean');
export const literal = <const T extends string | number | boolean | null>(expected: T): Schema<T> => v => { requireValue(v === expected); return expected; };
export const oneOf = <const T extends readonly string[]>(values: T): Schema<T[number]> => v => { requireValue(typeof v === 'string' && values.includes(v)); return v; };
export const nullable = <T>(schema: Schema<T>): Schema<T | null> => v => v === null ? null : schema(v);
export const maximum = (max: number): Schema<number> => v => { requireValue(isUint(v) && v <= max); return v; };
export const text = (max = 256): Schema<string> => v => { requireValue(typeof v === 'string'); utf8Size(v, max); return v; };
export function object<S extends Record<string, Schema<unknown>>>(shape: S): Schema<{
    [K in keyof S]: Infer<S[K]>;
}> {
    return value => {
        exact(value, Object.keys(shape));
        for (const key of Object.keys(shape))
            shape[key]!(value[key]);
        return value as {
            [K in keyof S]: Infer<S[K]>;
        };
    };
}
export function list<T>(schema: Schema<T>, max = 128, min = 0): Schema<T[]> {
    return v => {
        requireValue(Array.isArray(v) && v.length >= min && v.length <= max);
        for (const entry of v)
            schema(entry);
        return v as T[];
    };
}
export const pixels: Schema<Pixels> = v => { requireValue(typeof v === 'string' && /^[0-7]{4096}$/.test(v)); return v; };
export const cells: Schema<Cells> = v => {
    requireValue(Array.isArray(v) && v.length >= 1 && v.length <= 128);
    let previous = -1;
    for (const cell of v) {
        requireValue(Array.isArray(cell) && cell.length === 2 && isUint(cell[0]) && cell[0] < 4096 && cell[0] > previous && isUint(cell[1]) && cell[1] < 8);
        previous = cell[0];
    }
    return v as Cells;
};
export const checkpoint = object({ revision: uint, hash });
export const gridState = object({ revision: uint, hash, pixels });
