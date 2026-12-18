import { EventEmitter, NativeModule, requireOptionalNativeModule } from 'expo';

export type MicStatus = { type: 'started' | 'listening' | 'stopped' | 'error'; message?: string };

declare class MicStreamModule extends NativeModule<{ onStatus: (status: MicStatus) => void }> {
  /** Opens the push-to-talk WebSocket and streams the microphone to it. */
  start(url: string): Promise<void>;
  stop(): Promise<void>;
}

const native = requireOptionalNativeModule<MicStreamModule>('MicStream');

/** False where there's no native module (Android): live view hides hold-to-talk. */
export const micAvailable = !!native;

export default native ??
  (Object.assign(new EventEmitter(), {
    start: () => Promise.reject(new Error('Talk-back is iPhone only for now.')),
    stop: () => Promise.resolve(),
  }) as unknown as MicStreamModule);
