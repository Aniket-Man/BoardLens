import {engineLine,HINT_ENGINES,mergeLines} from './human-engines.mjs';
// Independent predictions on the exact same legal position.
export async function hintLines(engine,position,source){
 const ids=(HINT_ENGINES[source]||HINT_ENGINES.main).map(id=>id==='main'?position.mode:id);
 const lines=await Promise.all(ids.map(id=>engineLine(engine,position,id)));
 if(source==='agree'||source==='humanagree'){
  if(lines[0][0]!==lines[1][0])return [];
 }
 const result=mergeLines(lines);
 if((source==='both'||source==='agree')&&result.length===1)return [[result[0][0],'BOTH',3]];
 return result;
}
