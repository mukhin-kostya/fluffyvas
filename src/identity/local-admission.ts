import { validateAdmission } from './migration.js';
export class RoomAdmissionStore {
    constructor(private readonly roomDatabase: import('./database.js').RoomDatabase, private readonly wall: () => number = Date.now) { }
    async update(action: 'generation' | 'invalid' | 'read'): Promise<{
        generationWaitMs: number;
        invalidJoinWaitMs: number;
    }> {
        const now = this.wall();
        return this.roomDatabase.atomic(draft => {
            let value: import('./migration.js').AdmissionLimits;
            try {
                value = validateAdmission(draft.admissionLimits, now);
            }
            catch {
                value = { v: 2, lastSeenWall: now, generationStarts: [now, now, now], invalidJoins: [now, now, now, now, now] };
            }
            const wait = (list: number[], max: number) => list.length === max ? Math.max(0, Math.min(60000, 60000 + list[0]! - now)) : 0;
            const generationWaitMs = wait(value.generationStarts, 3), invalidJoinWaitMs = wait(value.invalidJoins, 5);
            if (action === 'generation' && generationWaitMs === 0)
                value.generationStarts.push(now);
            if (action === 'invalid' && invalidJoinWaitMs === 0)
                value.invalidJoins.push(now);
            draft.admissionLimits = value;
            return { generationWaitMs, invalidJoinWaitMs };
        });
    }
}
