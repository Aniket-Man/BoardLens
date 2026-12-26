const piece={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
export function hintLayer(board,g,u,level){
 const start=u.slice(0,2),end=u.slice(2,4);
 const a=board.querySelector('[data-square="'+start+'"]'),b=board.querySelector('[data-square="'+end+'"]');
 a.classList.add('hintSource');
 const name=piece[g.get(start).type];
 if(level===1)return 'Look at the '+name+' on '+start+'. Tap Hint again for an arrow.';
 b.classList.add('hintEnd');
 const pos=cell=>{const i=Array.from(board.children).indexOf(cell);return [i%8+.5,Math.floor(i/8)+.5]};
 const [x,y]=pos(a),[X,Y]=pos(b),angle=Math.atan2(Y-y,X-x)*180/Math.PI,d=Math.hypot(X-x,Y-y);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 8 8');svg.setAttribute('class','hintArrow');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');
 path.setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
 path.setAttribute('d','M .23 -.082 H '+(d-.39)+' V -.21 L '+(d-.02)+' 0 L '+(d-.39)+' .21 V .082 H .23 Z');
 svg.append(path);board.append(svg);
 return 'Move the '+name+' from '+start+' to '+end+(u[4]?' and promote to '+piece[u[4]]:'')+'.'
}
export function resultPanel(make,before,after,assisted,goal){
 const panel=make('section','','reward'+(assisted?' assisted':''));
 panel.setAttribute('role','status');
 const badge=make('span',assisted?'✓':'★','medal'),text=make('div');
 const change=after.rating-before.rating,xp=after.xp-before.xp;
 text.append(make('strong',assisted?'Solved with help':'Perfect solve!'),make('p',[
  xp?'+'+xp+' XP':'Practice',change?(change>0?'+':'')+change+' rating':'',after.day+' / '+goal+' today'
 ].filter(Boolean).join('  ·  ')));
 panel.append(badge,text);return panel
}
