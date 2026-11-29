import type { ErrorCode } from './model.js';
export class DomainError extends Error {
    constructor(readonly code: ErrorCode) { super(code); this.name = 'DomainError'; }
}
export function errorCode(error: unknown, fallback: ErrorCode): ErrorCode {
    return error instanceof DomainError ? error.code : fallback;
}
