// A comparison must use independent predictions on the same legal position.
export async function hintLines(engine,position,source){
 const fish=()=>engine.stockfish(position).then(x=>x.move);
 const maia=()=>engine.rank('maia',position).then(x=>x[0]?.move);
 const [a,b]=await Promise.all([source==='maia'?null:fish(),source==='sf'?null:maia()]);
 if((source!=='maia'&&!position.legal.includes(a))||(source!=='sf'&&!position.legal.includes(b)))throw Error('Invalid hint');
 if(a&&a===b)return [[a,'BOTH',3]];
 if(source==='agree')return [];
 return [a&&[a,'SF',0],b&&[b,'MAIA',1]].filter(Boolean);
}
