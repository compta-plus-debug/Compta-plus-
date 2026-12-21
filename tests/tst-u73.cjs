// v424 : bilan par sens du solde (407 débiteur à l'actif, découvert au passif, client créditeur au passif) aux deux plans ; menu « Vue d'ensemble financière » en espace BTP.
const {chromium}=require('playwright');const fs=require('fs');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const t=fs.readFileSync(__dirname+'/../src/72-plan-comptable-pcn.jsx','utf8');const s=t.indexOf('[',t.indexOf('=',t.indexOf('PLAN_COMPTABLE_PCN =')));
const PCN=eval(t.slice(s,t.indexOf('\n]',s)+2)).filter(a=>a.postable).map(({code,name,type})=>({code,name,type}));
const E=(id,lines)=>({id,date:'2026-03-01',createdAt:'2026-03-01T10:00:00Z',label:'e'+id,lines:lines.map(([account,debit,credit])=>({account,debit,credit}))});
const ACT=[{code:'512',name:'Banque',type:'Actif'},{code:'530',name:'Caisse',type:'Actif'},{code:'411',name:'Clients',type:'Actif'},{code:'4011',name:'Fournisseurs',type:'Passif'},{code:'101',name:'Capital',type:'Capitaux propres'},{code:'601',name:'Achats',type:'Charge'}];
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
for(const plan of ['pcn','actuel']){const pcn=plan==='pcn';
 const bq=pcn?'1111':'512',cl=pcn?'1311':'411',cap=pcn?'5412.1':'101',dette=pcn?'407':'4011';
 const accs=pcn?[...PCN,{code:'5412.1',name:'Capital',type:'Capitaux propres'}]:ACT;
 const ch=pcn?'7480':'601';
 const entries=[E(1,[[bq,10000,0],[cap,0,10000]]),E(2,[[dette,5000,0],[bq,0,5000]]),E(3,[[bq,2000,0],[cl,0,2000]]),E(4,[[ch,8000,0],[bq,0,8000]])];
 const {p,errs}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG',planComptable:plan},primary:true,cats:{accounts:accs,entries},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 await p.getByText('Rapports et analyse',{exact:true}).first().click();await p.waitForTimeout(900);
 await p.getByText('Bilan simplifié',{exact:true}).first().click();await p.waitForTimeout(700);
 let tx=(await p.evaluate(()=>document.body.innerText)).replace(/[\u00a0\u202f]/g,' ');
 ok(plan+' simplifié : '+dette+' à l\'actif (solde débiteur)',/solde débiteur/.test(tx),tx.slice(tx.indexOf('Bilan'),tx.indexOf('Bilan')+500));
 ok(plan+' simplifié : découvert au passif',/découvert/.test(tx),null);
 ok(plan+' simplifié : client créditeur au passif',/solde créditeur/.test(tx),null);
 ok(plan+' simplifié : actif = passif',!/Écart entre actif et passif/.test(tx),null);
 await p.getByRole('button',{name:'Présentation classée',exact:true}).click();await p.waitForTimeout(700);
 tx=(await p.evaluate(()=>document.body.innerText)).replace(/[\u00a0\u202f]/g,' ');
 ok(plan+' classé : découvert dans les dettes financières',/découvert/.test(tx)&&/solde débiteur/.test(tx),null);
 ok(plan+' classé : actif = passif',!/Écart entre actif et passif/.test(tx),null);
 ok(plan+' : aucune erreur de page',errs.length===0,errs.slice(0,3));
 await p.context().close().catch(()=>{});
}
// menu de vue d'ensemble en espace BTP
const init=()=>{const S=window.__srv;S.tables.companies[0].plan_tier='assisted';S.tables.companies[0].sectors=['btp'];S.tables.companies[0].sectors_locked=true;try{sessionStorage.clear()}catch(e){}};
const {p,errs}=await boot(b,{settings:{companyName:'BTP SA',currency:'HTG'},primary:true,cats:{entries:[E(1,[['512',100000,0],['101',0,100000]])],accounts:ACT},pageInit:new Function('return ('+init.toString()+')()')});
await p.waitForTimeout(900);
const menu=p.locator('[data-testid="menu-vue-financiere"]');
ok('btp : entrée « Vue d\'ensemble financière » présente',await menu.count()>0,null);
if(await menu.count()){await menu.first().click();await p.waitForTimeout(800);
 const tx=(await p.evaluate(()=>document.body.innerText)).replace(/[\u00a0\u202f]/g,' ');
 ok('btp : tableau de bord général affiché avec la trésorerie',/Trésorerie/.test(tx)&&/100[ .,]?000/.test(tx),tx.slice(0,400));}
ok('btp : aucune erreur de page',errs.length===0,errs.slice(0,3));
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
