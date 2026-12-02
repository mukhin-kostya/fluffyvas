import { hashArray } from './canonical.js';
import { hash, invitationCode, requireValue, utf8Size } from './primitives.js';

export const INVITATION_TTL_MS = 300000;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export function randomInvitation(fill: (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>): string {
    let code = '';
    while (code.length < 6) {
        for (const byte of fill(new Uint8Array(16))) {
            // 252 is divisible by 36: discard the tail to avoid modulo bias.
            if (byte < 252) code += alphabet[byte % alphabet.length];
            if (code.length === 6) return code;
        }
    }
    return code;
}
export function hashInvitation(code: string): string {
    return hashArray([2, 'invitation', invitationCode(code)]);
}
export function invitationRoomId(digest: string): string {
    hash(digest);
    const base64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let encoded = '', value = 0, bits = 0;
    for (let i = 0; i < 32; i += 2) {
        value = (value << 8) | parseInt(digest.slice(i, i + 2), 16);
        bits += 8;
        while (bits >= 6) {
            bits -= 6;
            encoded += base64[(value >>> bits) & 63];
        }
        value &= (1 << bits) - 1;
    }
    if (bits) encoded += base64[(value << (6 - bits)) & 63];
    return encoded;
}
export function parseInvitation(text: string): { roomId: string; secret: string } {
    utf8Size(text, 256);
    const code = text.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
    requireValue(/^[A-Za-z0-9]{6}$/.test(code), 'INVITATION_UNAVAILABLE');
    const secret = code.toUpperCase();
    return { roomId: invitationRoomId(hashInvitation(secret)), secret };
}
