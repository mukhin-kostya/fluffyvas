import { invitationRoomId, randomInvitation as generateInvitation } from '../../shared/invitation.js';
import { randomBytes, randomFillSync, createHmac, timingSafeEqual } from 'node:crypto';
import { ServiceFault, requireValue, isHash, isToken, capability } from '../../shared/primitives.js';
import type { Grant } from '../../shared/service-schemas.js';
import { hashBytes } from '../../shared/canonical.js';
import { grant as validateGrant } from '../../shared/service-schemas.js';
export const randomInvitation = (): string => generateInvitation(bytes => randomFillSync(bytes));
export const randomId = (): string => randomBytes(16).toString('base64url');
export const randomToken = (): string => randomBytes(32).toString('base64url');
export function equalSecret(a: string, b: string): boolean {
    const encoding = isHash(a) && isHash(b) ? 'hex' : isToken(a) && isToken(b) ? 'base64url' : null;
    if (!encoding)
        return false;
    const left = Buffer.from(a, encoding), right = Buffer.from(b, encoding);
    return left.length === right.length && timingSafeEqual(left, right);
}
export function tokenHash(token: string): string { capability(token); return hashBytes(Buffer.from(token, 'base64url')); }
export class Grants {
    readonly epoch: {
        generation: string;
        lastSeenWall: number;
        clockUnsafe: boolean;
    };
    private readonly key: Buffer;
    constructor(key: Uint8Array, private readonly wall: () => number = Date.now) {
        requireValue(key.length === 32);
        this.key = Buffer.from(key);
        this.epoch = { generation: randomId(), lastSeenWall: wall(), clockUnsafe: false };
        this.checkClock();
    }
    checkClock(): number {
        const now = this.wall();
        if (!Number.isSafeInteger(now) || now <= 0 || now < this.epoch.lastSeenWall)
            this.epoch.clockUnsafe = true;
        if (this.epoch.clockUnsafe)
            throw new ServiceFault('CLOCK_UNSAFE');
        this.epoch.lastSeenWall = now;
        return now;
    }
    private mac(g: Omit<Grant, 'mac'>): string {
        const input = [2, 'create', g.generation, g.roomId, g.requestId, g.installationId, g.memberId, g.ownerTokenHash, g.invitationHash, g.issuedAt, g.notAfter];
        return createHmac('sha256', this.key).update(JSON.stringify(input)).digest('base64url');
    }
    issue(request: Pick<Grant, 'requestId' | 'installationId' | 'memberId' | 'ownerTokenHash' | 'invitationHash'>): Grant {
        const issuedAt = this.checkClock();
        const body = { v: 2 as const, purpose: 'create' as const, generation: this.epoch.generation, roomId: invitationRoomId(request.invitationHash), ...request, issuedAt, notAfter: issuedAt + 30000 };
        return validateGrant({ ...body, mac: this.mac(body) });
    }
    valid(value: unknown): value is Grant {
        const now = this.checkClock();
        let g: Grant;
        try {
            g = validateGrant(value);
        }
        catch {
            return false;
        }
        return g.generation === this.epoch.generation && g.notAfter === g.issuedAt + 30000 && g.issuedAt <= now && now < g.notAfter && equalSecret(g.mac, this.mac(g));
    }
    close(): void { this.key.fill(0); this.epoch.clockUnsafe = true; }
}
