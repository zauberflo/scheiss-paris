import * as E from '../public/engine.js';
const N=+process.argv[2]||1000;
for(const l of [1,2,3]){let s=[],t=Date.now();for(let i=0;i<N;i++){const g=E.newGame('x',[{name:'a',bot:l}],{});while(!g.done){if(!g.dice){E.roll(g);continue}const m=E.botMove(g,l);m.hold?E.roll(g,m.hold):E.enter(g,m.cat)}s.push(E.totals(g.pl[0]).sum)}
s.sort((a,b)=>a-b);console.log(E.BOTS[l].name,'Schnitt',(s.reduce((a,b)=>a+b)/N).toFixed(1),'10%/90%',s[N*.1|0],s[N*.9|0],'ms/Partie',((Date.now()-t)/N).toFixed(1))}
