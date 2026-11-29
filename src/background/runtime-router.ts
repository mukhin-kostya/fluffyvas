import type { ContextKind } from '../protocol/model.js';
export interface NativePort {
    name: string;
    sender?: chrome.runtime.MessageSender | undefined;
    postMessage(message: unknown): void;
    disconnect(): void;
    onMessage: {
        addListener(callback: (message: unknown) => void): void;
    };
    onDisconnect: {
        addListener(callback: () => void): void;
    };
}
export interface LocalContext {
    readonly kind: ContextKind;
    readonly channelId: string;
    readonly port: NativePort;
    readonly tabId: number | null;
    readonly frameId: number | null;
    readonly documentId: string | null;
    active: boolean;
}
export { RoomRuntimeRouter } from './room-runtime-router.js';
