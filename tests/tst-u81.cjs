// v435 : reprise des soldes vers une entreprise neuve au PCN, et PCN proposé par défaut.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');const fs=require('fs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const E=(id,date,label,lines,x)=>({id,date,createdAt:date+'T10:00:00Z',label,lines:lines.map(([account,debit,credit])=>({account,debit,credit})),...(x||{})});
const pageInit=new Function("try{localStorage.removeItem('compta-plus-active-tab')}catch(e){};");
const admin=async(p)=>{await p.waitForTimeout(1500);await p.getByText('Administration',{exact:true}).first().click();await p.waitForTimeout(1500);};
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const entries=[
 E('a','2026-01-10','Capital',[['512',100000,0],['101',0,100000]]),
 E('v','2026-03-01','Vente à crédit',[['411',5000,0],['707',0,5000]],{invoiceId:'f1'}),
 E('h','2026-04-01','Achat à crédit',[['607',2000,0],['401',0,2000]]),
 E('c','2026-09-30',"Clôture de l'exercice au 2026-09-30 — Résultat : 3 000",[['707',5000,0],['607',0,2000],['110',0,3000]]),
 E('n','2026-10-05','Après clôture',[['512',50,0],['707',0,50]]),
];
const invoices=[{id:'f1',number:'F0001',date:'2026-03-01',client:'Client X',items:[{name:'R',qty:1,price:5000}],total:5000,paymentMode:'credit',status:'impayé',payments:[{id:'p1',date:'2026-10-02',amount:1000}]}];
const purchases=[{id:'h1',date:'2026-04-01',supplier:'Fourn Y',label:'Achat',amount:2000,paymentMode:'credit',status:'à payer'}];
let fichier;
{const {p,errs}=await boot(b,{settings:{companyName:'Ancienne SA',currency:'HTG',lastClosingDate:'2026-09-30',lockDate:'2026-09-30'},primary:true,cats:{entries,invoices,purchases},pageInit});
 await admin(p);const T=(i)=>p.locator('[data-testid="'+i+'"]');
 ok('A : panneau de préparation',(await T('reprise-preparer').count())===1);
 ok('A : avertissement écriture après la clôture',(await T('reprise-apres').count())===1&&/^1 /.test(await T('reprise-apres').innerText()));
 ok('A : 4 comptes (101, 110, 401, 411, 512)',(await T('reprise-ligne').count())===5,await T('reprise-ligne').count());
 ok('A : 512 proposé 1111 ; 110 proposé 550 ; 101 à choisir',(await T('reprise-cible-512').inputValue())==='1111'&&(await T('reprise-cible-110').inputValue())==='550'&&(await T('reprise-cible-101').inputValue())==='');
 let dl=null;p.on('download',(d)=>{dl=d});await T('reprise-telecharger').click();await p.waitForTimeout(800);
 ok('A : refus tant qu\'un compte manque',dl===null);
 for(const c of ['101','411','401']){const s=T('reprise-cible-'+c);if(!(await s.inputValue()))await s.selectOption(c==='101'?'5412':c==='411'?'1311':'4100');}
 await T('reprise-telecharger').click();for(let i=0;i<20&&!dl;i++)await p.waitForTimeout(300);
 ok('A : fichier téléchargé',!!dl);
 if(dl){fichier=JSON.parse(fs.readFileSync(await dl.path(),'utf8'));
  ok('A : soldes équilibrés, codes PCN',fichier.lignes.map(l=>l.code).sort().join()==='1111,1311,4100,5412,550'&&Math.abs(fichier.lignes.reduce((s,l)=>s+l.solde,0))<0.005,fichier.lignes);
  ok('A : créance ouverte à la clôture = 5 000 (règlement postérieur ignoré), dette 2 000',fichier.clients.length===1&&fichier.clients[0].amount===5000&&fichier.fournisseurs[0].amount===2000,fichier);}
 ok('A : ancienne entreprise inchangée',(await p.evaluate(()=>window.__srv.getCat('entries').length))===5);
 ok('A : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
if(fichier){const {p,errs}=await boot(b,{settings:{companyName:'Nouvelle SA',currency:'HTG',planComptable:'pcn'},primary:true,cats:{entries:[]},pageInit});
 await admin(p);const T=(i)=>p.locator('[data-testid="'+i+'"]');p.on('dialog',d=>d.accept());await p.evaluate(()=>{window.confirm=()=>true});
 ok('B : plan PCN chargé dans l\'entreprise neuve',await p.evaluate(()=>window.__srv.getCat('accounts').some(a=>a.code==='1111')));
 ok('B : bouton « plan actuel » proposé avant la 1re écriture',(await T('plan-actuel').count())===1);
 await T('reprise-fichier').setInputFiles({name:'x.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...fichier,lignes:fichier.lignes.slice(1)}))});await p.waitForTimeout(600);
 ok('B : fichier déséquilibré refusé',(await T('reprise-apercu').count())===0);
 await T('reprise-fichier').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fichier))});await p.waitForTimeout(600);
 ok('B : aperçu',(await T('reprise-apercu').count())===1);
 await T('reprise-valider').click();await p.waitForTimeout(2000);
 const st=await p.evaluate(()=>({e:window.__srv.getCat('entries'),i:window.__srv.getCat('invoices'),h:window.__srv.getCat('purchases'),c:window.__srv.getCat('clients')}));
 ok('B : une écriture d\'ouverture au 2026-10-01, équilibrée',st.e.length===1&&st.e[0].date==='2026-10-01'&&st.e[0].kind==='ouverture'&&Math.abs(st.e[0].lines.reduce((s,l)=>s+l.debit-l.credit,0))<0.005,st.e);
 ok('B : créance et dette ouvertes recréées',(st.i||[]).some(x=>x.client==='Client X'&&x.total===5000&&x.isOpeningBalance)&&(st.h||[]).some(x=>x.supplier==='Fourn Y'&&x.amount===2000)&&(st.c||[]).some(x=>x.name==='Client X'),st);
 ok('B : import proposé une seule fois',(await T('reprise-importer').count())===0);
 ok('B : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
{const {p,errs}=await boot(b,{settings:{companyName:'T',currency:'HTG',planComptable:'pcn'},primary:true,cats:{entries:[]},pageInit});
 await admin(p);await p.evaluate(()=>{window.confirm=()=>true});await p.locator('[data-testid="plan-actuel"]').click();await p.waitForTimeout(1500);
 const a=await p.evaluate(()=>({s:window.__srv.getCat('settings').planComptable,c:window.__srv.getCat('accounts').map(x=>x.code+':'+x.name)}));
 ok('C : retour au plan actuel avant la 1re écriture',a.s==='actuel'&&a.c.includes('101:Capital')&&!a.c.some(x=>x.startsWith('1111:')),a);
 ok('C : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
{const {p,errs}=await boot(b,{kv:{},pageInit});await p.waitForTimeout(3000);
 const a=await p.evaluate(()=>({s:(window.__srv.getCat('settings')||{}).planComptable,c:(window.__srv.getCat('accounts')||[]).map(x=>x.code),r:(window.__srv.getCat('products')||[]).map(x=>x.account)}));
 ok('D : entreprise neuve (aucun réglage enregistré) : PCN par défaut et plan PCN chargé',a.s==='pcn'&&a.c.includes('1111')&&a.r.every(x=>/^6/.test(String(x))),a);
 ok('D : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
console.log(fails?fails+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(fails?1:0)})();
