import { WebSocket } from 'ws';
import type { ClientOptions } from 'ws';
import type { ConnectionOptions } from 'node:tls';
type Waiter={resolve:(value:unknown)=>void;reject:(error:Error)=>void;timer:ReturnType<typeof setTimeout>};
interface Reader {frames:unknown[];waiters:Waiter[];closed:boolean}
const readers=new WeakMap<WebSocket,Reader>();
function reader(socket:WebSocket):Reader{
 const existing=readers.get(socket);if(existing)return existing;
 const state:Reader={frames:[],waiters:[],closed:false};readers.set(socket,state);
 const fail=()=>{state.closed=true;for(const w of state.waiters){clearTimeout(w.timer);w.reject(new Error('FIXTURE_SOCKET_CLOSED'));}state.waiters.length=0;};
 socket.on('close',fail);socket.on('error',fail);
 socket.on('message',bytes=>{
  let value:unknown;try{value=JSON.parse(bytes.toString()) as unknown;}catch{socket.terminate();return;}
  const waiter=state.waiters.shift();if(waiter){clearTimeout(waiter.timer);waiter.resolve(value);return;}
  if(state.frames.length>=64){state.frames.length=0;socket.terminate();return;}state.frames.push(value);
 });return state;
}
export async function fixtureSocket(url:string,options:ClientOptions&Pick<ConnectionOptions,'servername'>={},control=false):Promise<WebSocket>{
 if(options.rejectUnauthorized===false)throw new Error('FIXTURE_TLS_BYPASS_FORBIDDEN');
 const socket=new WebSocket(url,control?'fluffyvas.v2.control':'fluffyvas.v2',{...options,maxPayload:16384,perMessageDeflate:false,skipUTF8Validation:false});
 reader(socket);
 await new Promise<void>((resolve,reject)=>{
  const timer=setTimeout(()=>{socket.terminate();reject(new Error('FIXTURE_CONNECT_TIMEOUT'));},2000);
  socket.once('open',()=>{clearTimeout(timer);resolve();});
  socket.once('error',()=>{clearTimeout(timer);reject(new Error('FIXTURE_CONNECT_FAILED'));});
 });return socket;
}
export function nextFrame(socket:WebSocket,timeoutMs=2000):Promise<unknown>{
 const state=reader(socket);if(state.frames.length)return Promise.resolve(state.frames.shift());
 if(state.closed)return Promise.reject(new Error('FIXTURE_SOCKET_CLOSED'));
 return new Promise((resolve,reject)=>{
  const waiter:Waiter={resolve,reject,timer:setTimeout(()=>{const index=state.waiters.indexOf(waiter);if(index>=0)state.waiters.splice(index,1);reject(new Error('FIXTURE_FRAME_TIMEOUT'));},timeoutMs)};
  state.waiters.push(waiter);
 });
}
