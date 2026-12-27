// v441 : après le retour au plan actuel, une fenêtre restée au PCN ne doit pas ramener les comptes du PCN.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
const pageInit=new Function("try{localStorage.clear()}catch(e){};");
const T=(p,i)=>p.locator('[data-testid="'+i+'"]');const w=(p,n)=>p.waitForTimeout(n||1500);
const go=async(p,n)=>{await p.getByText(n,{exact:true}).first().click();await w(p);};
const retour=async(p)=>{await go(p,'Administration');await p.evaluate(()=>{window.confirm=()=>true});await T(p,'plan-actuel').click();await w(p,3000);};
let f=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)f++};
const lire=(p)=>p.evaluate(()=>({pl:window.__srv.getCat('settings').planComptable,a:window.__srv.getCat('accounts'),pr:window.__srv.getCat('products')}));
const sain=(x)=>x.pl==='actuel'&&x.a.some(a=>a.code==='101'&&a.name==='Capital')&&x.a.some(a=>a.code==='512')&&!x.a.some(a=>a.code==='1111'||a.code==='27')&&x.pr.every(q=>/^70/.test(q.account));
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
{const {p,errs}=await boot(b,{settings:{companyName:'N',currency:'HTG',planComptable:'pcn'},primary:true,cats:{entries:[]},pageInit});await w(p,4000);
 const q=await boot(b,{kv:await p.evaluate(()=>window.__srv.kv),primary:true,pageInit});await w(q.p,5000);
 // Les deux fenêtres partagent le même serveur : on recopie d'abord ce que la seconde a enregistré.
 await p.evaluate((kv)=>{window.__srv.kv=kv;},await q.p.evaluate(()=>window.__srv.kv));
 await retour(p);ok('retour : plan actuel, sans compte PCN',sain(await lire(p)),null);
 await q.p.evaluate((kv)=>{window.__srv.kv=kv;},await p.evaluate(()=>window.__srv.kv));
 await q.p.evaluate(()=>{window.dispatchEvent(new Event('focus'))});await w(q.p,6000);
 const x=await lire(q.p);ok('2e fenêtre restée au PCN : le plan actuel reste en place',sain(x),{pl:x.pl,n:x.a.length});
 ok('aucune erreur',errs.length===0&&q.errs.length===0,[...errs,...q.errs].slice(0,2));await p.close();await q.p.close();}
{const pcn=[['1111','Banque Siège Social'],['101','Caisse Siège Social'],['27','MARCHANDISES EN TRANSIT'],['999','Compte à moi']].map(([code,name])=>({code,name,type:'Actif'}));
 const {p,errs}=await boot(b,{settings:{companyName:'A',currency:'HTG',planComptable:'actuel'},primary:true,cats:{entries:[],accounts:pcn},pageInit});await w(p,5000);
 const x=await lire(p);ok('entreprise déjà abîmée : réparée à l\'ouverture, compte ajouté conservé',x.a.some(a=>a.code==='101'&&a.name==='Capital')&&!x.a.some(a=>a.code==='1111')&&x.a.some(a=>a.code==='999'),x.a.slice(0,5));ok('aucune erreur',errs.length===0,errs.slice(0,2));await p.close();
 const r=await boot(b,{settings:{companyName:'E',currency:'HTG',planComptable:'actuel'},primary:true,cats:{entries:[{id:'e',date:'2026-01-05',label:'x',lines:[{account:'1111',debit:1,credit:0},{account:'101',debit:0,credit:1}]}],accounts:pcn},pageInit});await w(r.p,5000);
 ok('avec des écritures : aucun compte retiré',(await lire(r.p)).a.some(a=>a.code==='1111'&&a.name==='Banque Siège Social'),null);await r.p.close();}
console.log(f?f+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(f?1:0)})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
