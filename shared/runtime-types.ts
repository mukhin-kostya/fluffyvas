import type { Infer, Schema } from './primitives.js';
export type Frame<R extends Record<string, Schema<unknown>>> = {
    [K in keyof R]: {
        v: 2;
        type: K;
        channelId: string | null;
        messageNo: number;
        replyTo: number | null;
        payload: Infer<R[K]>;
    };
}[keyof R];
