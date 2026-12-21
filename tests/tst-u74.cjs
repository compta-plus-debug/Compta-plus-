// v426 : plan actuel, la trésorerie du tableau de bord compte toute la classe 5 (5124 compte en dollars, 5112 chèques) comme le flux.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const E=(id,lines)=>({id,date:'2026-03-01',createdAt:'2026-03-01T10:00:00Z',label:'e'+id,lines:lines.map(([account,debit,credit])=>({account,debit,credit}))});
const A=[{code:'512',name:'Banque',type:'Actif'},{code:'530',name:'Caisse',type:'Actif'},{code:'5124',name:'Banque en dollars',type:'Actif'},{code:'101',name:'Capital',type:'Capitaux propres'}];
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const entries=[E(1,[['512',100000,0],['101',0,100000]]),E(2,[['5124',13000,0],['512',0,13000]])];
const {p,errs}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG',planComptable:'actuel'},primary:true,cats:{accounts:A,entries},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
const txt=async()=>(await p.evaluate(()=>document.body.innerText)).replace(/[\u00a0\u202f]/g,' ');
const card=(await txt()).split('Trésorerie (Banque + Caisse)')[1]||'';
ok('tableau de bord : trésorerie 100 000 (banque + dollars)',/100[ .,]?000/.test(card.slice(0,60)),card.slice(0,60));
await p.getByText('Rapports et analyse',{exact:true}).first().click();await p.waitForTimeout(900);
await p.getByText('Flux de trésorerie',{exact:true}).first().click();await p.waitForTimeout(700);
const fx=await txt();const fin=(fx.split('Trésorerie en fin de période')[1]||'').slice(0,40);
ok('flux : fin 100 000',/100[ .,]?000/.test(fin),fin);
ok('aucune erreur de page',errs.length===0,errs.slice(0,3));
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
