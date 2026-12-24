// v434 : écarts de change. Compte en dollars en résultat ; au PCN, aucune écriture latente (pas de 476/477).
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const E=(id,date,label,lines,x)=>({id,date,createdAt:date+'T10:00:00Z',label,lines:lines.map(([account,debit,credit])=>({account,debit,credit})),...(x||{})});
const nav=async(Q)=>{await Q.getByText('Comptabilité',{exact:true}).first().click();await Q.waitForTimeout(600);await Q.getByRole('button',{name:'Clôture',exact:true}).first().click();await Q.waitForTimeout(300);await Q.getByRole('button',{name:'Exercices clos',exact:true}).click();await Q.waitForTimeout(500);await Q.locator('[data-testid="exo-view-devises"]').click();await Q.waitForTimeout(400);};
const bl=(e,c)=>e.lines.filter(l=>l.account===c).reduce((s,l)=>s+l.debit-l.credit,0);
const pageInit=new Function("try{localStorage.removeItem('compta-plus-active-tab')}catch(e){};");
async function cas(b,{pcn,taux,apres}){
  const usd=pcn?'1121':'5121',bq=pcn?'1111':'512',cli=pcn?'1312':'411',vte=pcn?'6001':'701';
  const entries=[E('u1','2026-01-05','Achat de dollars',[[usd,130000,0],[bq,0,130000]],{fxc:{type:'buy',usd:1000,rate:130,cost:130000,commission:0,source:bq}}),
    E('f1','2026-03-01','Créance en devise',[[cli,13000,0],[vte,0,13000]],{fx:{type:'open',docId:'f1',kind:'creance',currency:'USD',amount:100,rate:130,party:'X',ref:''}})];
  if(apres)entries.push(E('u2','2026-10-18','Vente de dollars',[[bq,65000,0],[usd,0,65000]],{fxc:{type:'sell',usd:500,rate:130,costOut:65000,commission:0,source:bq}}));
  const r=await boot(b,{settings:{companyName:'T',currency:'HTG',...(pcn?{planComptable:'pcn'}:{}),fxRates:[{id:'r1',date:'2026-01-01',currency:'USD',rate:130}]},primary:true,cats:{entries,...(pcn?{accounts:[{code:usd,name:'Banque USD',type:'Actif'},{code:bq,name:'Banque',type:'Actif'},{code:cli,name:'Clients',type:'Actif'},{code:vte,name:'Ventes',type:'Produit'}]}:{})},pageInit});
  const p=r.p,T=(id)=>p.locator('[data-testid="'+id+'"]');await nav(p);
  await T('reval-date').fill('2026-10-15');await p.waitForTimeout(300);await T('reval-rate-USD').fill(String(taux));await p.waitForTimeout(300);
  const n0=(await p.evaluate(()=>window.__srv.getCat('entries'))).length;
  const book=async()=>{await T('reval-expert').fill('Marie Expert');await T('reval-validated').check();await T('reval-book').click({timeout:3000}).catch(()=>{});await p.waitForTimeout(1500);};
  const get=()=>p.evaluate(()=>window.__srv.getCat('entries'));
  return {...r,p,T,n0,book,get,usd};
}
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
{const c=await cas(b,{taux:120});await c.book();let e=await c.get();const er=e.find(x=>x.exoReval&&x.fxc);
 ok('A : baisse du dollar : 666 D 10 000 / 5121 C 10 000',!!er&&bl(er,'666')===10000&&bl(er,'5121')===-10000,er&&er.lines);
 ok('A : 3 écritures ajoutées',e.length===c.n0+3,e.length);
 await c.book();ok('A : pas de double comptabilisation',(await c.get()).length===c.n0+3);
 ok('A : écart du compte en dollars désormais nul',/aucun/.test(await c.T('reval-table').innerText()));
 ok('A : aucune erreur',c.errs.length===0,c.errs.slice(0,2));await c.p.close();}
{const c=await cas(b,{pcn:true,taux:140});
 ok('B : PCN : avertissement affiché',(await c.T('reval-pcn').count())===1);
 ok('B : PCN : ni 476 ni 477 proposés',!/47[67]/.test(await c.T('reval-proposal').innerText()),await c.T('reval-proposal').innerText());
 await c.book();const e=await c.get(),n=e.slice(c.n0);
 ok('B : PCN : une seule écriture, 1121 D 10 000 / 65051 C 10 000',n.length===1&&bl(n[0],'1121')===10000&&bl(n[0],'65051')===-10000,n);
 const a=await c.p.evaluate(()=>window.__srv.getCat('accounts').map(x=>x.code));
 ok('B : PCN : aucun compte 476/477 créé, 65051 présent',!a.includes('476')&&!a.includes('477')&&a.includes('65051'),a);
 ok('B : aucune erreur',c.errs.length===0,c.errs.slice(0,2));await c.p.close();}
{const c=await cas(b,{taux:140,apres:true});await c.book();
 const e=await c.get(),adj=e.find(x=>x.fxc&&x.fxc.type==='reval'&&!x.exoReval);
 ok('C : vente après la date : ajustement 666 D 5 000 / 5121 C 5 000, daté de la vente',!!adj&&adj.date==='2026-10-18'&&bl(adj,'666')===5000&&bl(adj,'5121')===-5000,adj);
 const solde=e.reduce((s,x)=>s+bl(x,'5121'),0);ok('C : solde final 5121 = 500 $ x 140 = 70 000',solde===70000,solde);
 await c.T('exo-view-devises').click().catch(()=>{});
 await c.p.getByText('Rapports',{exact:false}).first().click();await c.p.waitForTimeout(600);await c.p.getByText(/flux de trésorerie/i).first().click();await c.p.waitForTimeout(600);
 ok('C : tableau des flux : ligne « Effet des variations de change »',(await c.T('flux-change').count())===1&&/5[^0-9]?000/.test(await c.T('flux-change').innerText()));await c.p.close();}
console.log(fails?fails+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(fails?1:0)})();
