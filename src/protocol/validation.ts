export class ValidationError extends Error {
    constructor() { super('INVALID_MESSAGE'); this.name = 'ValidationError'; }
}
export function requireValid(condition: unknown): asserts condition {
    if (!condition)
        throw new ValidationError();
}
export const uint = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
export const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{21}[AQgw]$/.test(value);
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
