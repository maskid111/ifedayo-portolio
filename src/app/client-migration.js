import {clientProjects,CLIENT_MARKER_ID,normalizeProjectUrl,isCatalogMetadata} from './developer-catalog.js';

// Add the client websites once. The marker keeps later edits and deletions intact.
export async function migrateClientProjects(firebase,user){
 if(!firebase.isAdmin(user))throw Error('Administrator access required.');
 const {db,doc,collection,getDoc,getDocs,runTransaction,serverTimestamp}=firebase;
 const marker=doc(db,'projects',CLIENT_MARKER_ID);
 if((await getDoc(marker)).exists())return 0;
 const snapshot=await getDocs(collection(db,'projects'));
 const refs=new Map(snapshot.docs.filter(item=>!isCatalogMetadata({...item.data(),id:item.id})).map(item=>[item.id,doc(db,'projects',item.id)]));
 const targets=new Map();
 for(const source of clientProjects){let id=source.id;while(refs.has(id))id='client-'+id;const reference=doc(db,'projects',id);refs.set(id,reference);targets.set(source.id,reference);}
 return runTransaction(db,async transaction=>{
  if((await transaction.get(marker)).exists())return 0;
  const snapshots=await Promise.all([...refs.values()].map(reference=>transaction.get(reference)));
  const urls=new Set(snapshots.filter(item=>item.exists()).map(item=>normalizeProjectUrl(item.data().liveUrl||item.data().url)));
  let imported=0;
  for(const {id,aliases=[],...data} of clientProjects){
   if([data.liveUrl,...aliases].some(url=>urls.has(normalizeProjectUrl(url))))continue;
   transaction.set(targets.get(id),{...data,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),updatedBy:user.email});
   imported++;
  }
  transaction.set(marker,{kind:'catalog-migration',version:1,importedAt:serverTimestamp(),importedBy:user.email});
  return imported;
 });
}
