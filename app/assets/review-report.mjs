import {annotation,grades,reportStats,reportPlayer,clockText,captured} from './review.mjs';
const el=(tag,text='',cls='')=>{const x=document.createElement(tag);x.textContent=text;x.className=cls;return x};
const glyph={p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};
export function notation(m){return m.san.startsWith('O-O')?m.san:(m.piece==='p'?'':glyph[m.piece])+(m.piece==='p'?m.san:m.san.slice(1))}
export function playerRow(headers,side,moves,n,clocks,active){
 const host=el('div','','reviewPlayer'),avatar=el('img'),copy=el('div','','playerCopy'),p=reportPlayer(headers,side);
 avatar.src='./avatar-'+(side==='w'?'white':'black')+'.png';avatar.alt='';
 copy.append(el('strong',p.name+(p.elo?' · '+p.elo:'')),el('small',captured(moves,n,side).map(x=>glyph[x]).join(' ')||'No captures'));
 const clock=el('span',clockText(clocks[n]?.[side]),'reviewClock'+(active?' active':''));
 clock.title='Remaining clock from PGN';host.append(avatar,copy,clock);return host
}
export function reportPanel(stats,headers,moves,makeBadge){
 const host=el('section','','gameReport'),w=reportStats(stats,'w'),b=reportStats(stats,'b');
 const title=el('h2','Game report');host.append(title);
 const scores=el('div','','reviewScores');
 for(const [side,s] of [['w',w],['b',b]]){
  const p=reportPlayer(headers,side),col=el('div','','accuracyCard'),avatar=el('img');avatar.src='./avatar-'+(side==='w'?'white':'black')+'.png';avatar.alt='';
  col.append(avatar,el('span',p.name),el('strong',s.accuracy===null?'—':s.accuracy.toFixed(1)+'%'),el('small',s.total+' moves analysed'));scores.append(col)
 }
 host.append(scores,el('p','Mean move accuracy · independent Stockfish estimate','sub'));
 const table=el('table','','reviewCounts'),head=el('tr');for(const t of ['Move quality','White','Black'])head.append(el('th',t));table.append(head);
 for(const grade of grades){const row=el('tr'),cell=el('th');cell.append(makeBadge({label:grade}),el('span',grade==='Miss'?'Missed opportunity':grade));row.append(cell,el('td',String(w.counts[grade])),el('td',String(b.counts[grade])));table.append(row)}
 host.append(table,el('h2','Skills observed'));
 for(const skill of ['Development','King safety','Captures','Recaptures','Forcing moves']){
  const row=el('div','','skillRow');row.append(el('span',skill),el('b',String(w.skills[skill]||0)+' / '+String(b.skills[skill]||0)));host.append(row)
 }
 host.append(el('p','White / Black counts of well-played moves in each skill. Not a rating or mastery score.','sub'));
 return host
}
