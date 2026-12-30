export const ENGINE_LINES={stockfish:['SF',0],maia:['MAIA',1],scratch:['V2',2],rodent:['RODENT',4],chessformer:['CF',5],hybrid:['HYBRID',3],mix:['MIX',3]};
export const ENGINE_NAMES={stockfish:'Stockfish',maia:'Maia',scratch:'Scratch v2',rodent:'Rodent IV',chessformer:'Chessformer',hybrid:'Maia + Stockfish',mix:'Mix Move'};
export const COMPARISONS={main:'Main engine only',classic:'Stockfish + Maia',human:'Rodent IV + Chessformer',all:'All five engines'};
export const HINT_ENGINES={main:['main'],sf:['stockfish'],maia:['maia'],both:['stockfish','maia'],agree:['stockfish','maia'],rodent:['rodent'],chessformer:['chessformer'],human:['rodent','chessformer'],humanagree:['rodent','chessformer'],all:['stockfish','maia','scratch','rodent','chessformer']};
const comparisons={main:[],classic:['stockfish','maia'],human:['rodent','chessformer'],all:['stockfish','maia','scratch','rodent','chessformer']};
export function comparisonEngines(main,comparison){return [...new Set([main,...(comparisons[comparison]||[])])]}
export async function engineLine(engine,p,id){
 const move=id==='stockfish'?(await engine.stockfish(p)).move:['hybrid','mix'].includes(id)?await engine.choose({...p,mode:id}):(await engine.rank(id,p))[0]?.move;
 if(!p.legal.includes(move))throw Error(ENGINE_NAMES[id]+' returned no legal move');
 return [move,...ENGINE_LINES[id]];
}
export function mergeLines(lines){
 const grouped=new Map();
 for(const [move,label,color] of lines){
  if(!grouped.has(move))grouped.set(move,[move,label,color]);
  else {const x=grouped.get(move);x[1]+='+'+label;x[2]=3;}
 }
 return [...grouped.values()];
}
