import { Store } from '../../server/src/store.js';
import { Grants } from '../../server/src/grants.js';
import { RoomService } from '../../server/src/room.js';
const store=new Store(process.argv[2]!),grants=new Grants(new Uint8Array(32).fill(9)),service=new RoomService(store,grants);
if(store.rooms().length!==0)throw new Error('EXPIRED_DATA_REMAINED');
service.close();store.close();grants.close();process.stdout.write('PURGED\n');
