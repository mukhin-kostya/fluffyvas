import { createServer,connect } from 'node:net';
import type { Socket } from 'node:net';
// Bounded opaque TCP delay, never message inspection or persisted payload capture.
export async function delayedProxy(targetPort:number,delayMs:number,port=8787){
 const sockets=new Set<Socket>(),clearers=new Set<()=>void>();
 function pipe(source:Socket,destination:Socket){
  let queue:{bytes:Buffer;due:number}[]=[],size=0,timer:ReturnType<typeof setTimeout>|null=null,blocked=false;
  const clear=()=>{if(timer)clearTimeout(timer);timer=null;queue=[];size=0;};clearers.add(clear);
  const flush=()=>{timer=null;if(source.destroyed||destination.destroyed){clear();return;}if(blocked)return;
   while(queue.length&&queue[0]!.due<=performance.now()){const item=queue.shift()!;size-=item.bytes.length;if(!destination.write(item.bytes)){blocked=true;source.pause();return;}}
   if(queue.length)timer=setTimeout(flush,Math.max(1,queue[0]!.due-performance.now()));
  };
  source.on('data',bytes=>{if(!Buffer.isBuffer(bytes)){source.destroy();destination.destroy();return;}if(queue.length>=32||size+bytes.length>524288){source.destroy();destination.destroy();clear();return;}queue.push({bytes,due:performance.now()+delayMs});size+=bytes.length;if(!timer)flush();});
  destination.on('drain',()=>{blocked=false;source.resume();flush();});
  source.on('close',()=>{clearers.delete(clear);clear();destination.destroy();});
 }
 const server=createServer(source=>{
  const destination=connect(targetPort,'127.0.0.1');for(const socket of [source,destination]){sockets.add(socket);socket.on('error',()=>socket.destroy());socket.on('close',()=>sockets.delete(socket));}pipe(source,destination);pipe(destination,source);
 });
 await new Promise<void>(resolve=>server.listen(port,'127.0.0.1',resolve));
 return {async close(){for(const clear of clearers)clear();clearers.clear();for(const socket of sockets)socket.destroy();await new Promise<void>(resolve=>server.close(()=>resolve()));}};
}
