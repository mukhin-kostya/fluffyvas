import { WebSocket } from 'ws';
import type { ClientOptions } from 'ws';
export async function fixtureSocket(url: string, options: ClientOptions = {}, control = false): Promise<WebSocket> {
  const socket = new WebSocket(url, control ? 'fluffyvas.v2.control' : 'fluffyvas.v2', options);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { socket.terminate(); reject(new Error('FIXTURE_CONNECT_TIMEOUT')); }, 2000);
    socket.once('open', () => { clearTimeout(timer); resolve(); });
    socket.once('error', () => { clearTimeout(timer); reject(new Error('FIXTURE_CONNECT_FAILED')); });
  });
  return socket;
}
export function nextFrame(socket: WebSocket): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('FIXTURE_FRAME_TIMEOUT')); }, 2000);
    const cleanup = () => { clearTimeout(timer); socket.off('message', receive); socket.off('close', closed); };
    const receive = (bytes: Buffer) => { cleanup(); try { resolve(JSON.parse(bytes.toString()) as unknown); } catch { reject(new Error('FIXTURE_BAD_FRAME')); } };
    const closed = () => { cleanup(); reject(new Error('FIXTURE_SOCKET_CLOSED')); };
    socket.once('message', receive); socket.once('close', closed);
  });
}
