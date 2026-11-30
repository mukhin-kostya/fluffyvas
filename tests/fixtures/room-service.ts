import { delayedProxy } from './delayed-proxy.js';
import { createServer } from 'node:http';
import type { ClientFrame } from '../../shared/service-schemas.js';
import type { Peer,SocketHooks } from '../../server/src/socket.js';
import { Endpoint } from '../../server/src/socket.js';
import { Store } from '../../server/src/store.js';
import { Grants } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
import { serviceFiles } from './service.js';
import path from 'node:path';
// Deliberately private plain-loopback fixture. Production always terminates native TLS.
export async function browserRoomService(extensionIds: ReadonlySet<string>,delayMs=0) {
    let offline=false,opening:string|null=null;const heldOpenings:{peer:Peer;frame:ClientFrame}[]=[];
    const peers=new Map<'creator'|'partner',Peer>(),held=new Set<'creator'|'partner'>(),delayed:{peer:Peer;frame:ClientFrame}[]=[];
    const files = await serviceFiles(), store = new Store(path.join(files.state, 'rooms.sqlite')), grants = new Grants(new Uint8Array(32).fill(7)), service = new RoomService(store, grants), server = createServer((_q, r) => r.writeHead(404).end());
    const endpoint = new Endpoint(server,extensionIds,{
        frame(peer,frame){
            if(offline){peer.close();return;}if(frame.type===opening&&heldOpenings.length<4){heldOpenings.push({peer,frame});return;}
            const room=peer.roomId?store.getRoom(peer.roomId):null,role=peer.memberId===room?.creator.memberId?'creator':'partner';
            if(frame.type==='sync.applied'&&held.has(role)&&delayed.length<16){delayed.push({peer,frame});return;}
            const result=service.frame(peer,frame);if(peer.memberId&&peer.roomId){const r=store.getRoom(peer.roomId);if(r)peers.set(peer.memberId===r.creator.memberId?'creator':'partner',peer);}return result;
        },
        closed:peer=>service.closed(peer),failed:(peer,code)=>service.failed(peer,code),
    } satisfies SocketHooks);
    await new Promise<void>(resolve => server.listen(delayMs?0:8787, '127.0.0.1', resolve));
    const address=server.address();if(!address||typeof address==='string')throw new Error('FIXTURE_BIND_FAILED');
    const proxy=delayMs?await delayedProxy(address.port,delayMs):null;
    return { store,disconnect(role:'creator'|'partner'){peers.get(role)?.close();},openingHeldCount(){return heldOpenings.length;},holdOpening(type:string){opening=type;},releaseOpening(){opening=null;for(const {peer,frame}of heldOpenings.splice(0))if(!peer.closed)service.frame(peer,frame);},networkDown(){offline=true;for(const peer of peers.values())peer.close();},invalidOutput(role:'creator'|'partner',kind:string){const peer=peers.get(role);if(!peer)throw new Error('FIXTURE_PEER_UNAVAILABLE');peer.socket.send(JSON.stringify({v:2,type:kind,payload:{html:'<script>arbitrary</script>',color:7}}));},protocolFailure(role:'creator'|'partner'){peers.get(role)?.fail('PROTOCOL_VIOLATION');},holdApplied(role:'creator'|'partner'){held.add(role);},release(){held.clear();for(const {peer,frame}of delayed.splice(0))if(!peer.closed)service.frame(peer,frame);},async close() { await proxy?.close();delayed.length=0;held.clear();service.close(); endpoint.close(); await new Promise<void>(resolve => server.close(() => resolve())); store.close(); grants.close(); await files.cleanup(); } };
}
