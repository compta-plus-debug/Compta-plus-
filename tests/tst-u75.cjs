// v427 : alerte visible quand une caisse est négative (tableau de bord et bilan), aux deux plans.
const {chromium}=require('playwright');const fs=require('fs');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const E=(id,lines)=>({id,date:'2026-03-01',createdAt:'2026-03-01T10:00:00Z',label:'e'+id,lines:lines.map(([account,debit,credit])=>({account,debit,credit}))});
async function cas(b,nom,settings,A,entries,codeCaisse,attendu){
  const {p,errs}=await boot(b,{settings,primary:true,cats:{accounts:A,entries},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
  const txt=async()=>(await p.evaluate(()=>document.body.innerText)).replace(/[\u00a0\u202f]/g,' ');
  const n=await p.getByTestId('alerte-caisse-negative').count();
  ok(nom+' : alerte tableau de bord '+(attendu?'visible':'absente'),(n>0)===attendu,n);
  if(attendu){const t=await p.getByTestId('alerte-caisse-negative').innerText();ok(nom+' : cite le compte '+codeCaisse+' et -30 000',t.includes(codeCaisse)&&/30[ .,]?000/.test(t.replace(/[\u00a0\u202f]/g,' ')),t)}
  await p.getByText('Rapports et analyse',{exact:true}).first().click();await p.waitForTimeout(900);
  const bt=p.getByText('Bilan simplifié',{exact:true}).first();if(await bt.count()){await bt.click();await p.waitForTimeout(700);}
  const nb=await p.getByTestId('bilan-alerte-caisse').count();
  ok(nom+' : alerte bilan '+(attendu?'visible':'absente'),(nb>0)===attendu,nb);
  ok(nom+' : aucune erreur de page',errs.length===0,errs.slice(0,3));
  await p.close();
}
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const Aa=[{code:'512',name:'Banque',type:'Actif'},{code:'530',name:'Caisse',type:'Actif'},{code:'101',name:'Capital',type:'Capitaux propres'}];
await cas(b,'plan actuel caisse -30 000',{companyName:'Essai SA',currency:'HTG',planComptable:'actuel'},Aa,[E(1,[['530',0,30000],['101',30000,0]])],'530',true);
await cas(b,'plan actuel caisse positive',{companyName:'Essai SA',currency:'HTG',planComptable:'actuel'},Aa,[E(1,[['530',30000,0],['101',0,30000]])],'530',false);
const t=fs.readFileSync(__dirname+'/../src/72-plan-comptable-pcn.jsx','utf8');const s0=t.indexOf('[',t.indexOf('=',t.indexOf('PLAN_COMPTABLE_PCN =')));
const Ap=[...eval(t.slice(s0,t.indexOf('\n]',s0)+2)).filter(a=>a.postable).map(({code,name,type})=>({code,name,type})),{code:'5412.1',name:'Capital — Associé',type:'Capitaux propres'}];
await cas(b,'PCN caisse -30 000',{companyName:'Essai PCN',currency:'HTG',planComptable:'pcn'},Ap,[E(1,[['101',0,30000],['5412.1',30000,0]])],'101',true);
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
