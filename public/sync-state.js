// A delayed poll must never revive an ended operation or replace a newer one.
export function mergeSyncSnapshot(current,incoming){
 if(!current||!incoming||current.id!==incoming.id)return current;
 if(current.active===false&&incoming.active!==false)return current;
 if(Number.isFinite(current.revision)&&Number.isFinite(incoming.revision)&&incoming.revision<current.revision)return current;
 return incoming;
}
