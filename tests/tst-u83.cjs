// v437 : sources et emplois de fonds, tableau des amortissements et annexe au PCN.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const E=(id,date,label,lines,x)=>({id,date,createdAt:date+'T10:00:00Z',label,lines:lines.map(([account,debit,credit])=>({account,debit,credit})),...(x||{})});
const pageInit=new Function("try{localStorage.removeItem('compta-plus-active-tab')}catch(e){};");
const acc=[['1111','Banque','Actif'],['1311','Clients','Actif'],['3601','Mobilier','Actif'],['396','Amort bureau','Actif'],['4100','Fournisseurs','Passif'],['4201','Prêts','Passif'],['5412','Actions','Capitaux propres'],['550','BNR','Capitaux propres'],['60012','Ventes','Produit'],['70211','Achats','Charge'],['7424','Dotations','Charge'],['6851','Gain cession','Produit']].map(([code,name,type])=>({code,name,type}));
const entries=[
 E('k','2025-01-05','Capital',[['1111',100000,0],['5412',0,100000]]),
 E('m0','2025-02-01','Mobilier ancien',[['3601',10000,0],['1111',0,10000]]),
 E('d0','2025-08-01','Dotation N-1',[['7424',2000,0],['396',0,2000]]),
 E('c0','2025-09-30',"Clôture de l'exercice au 2025-09-30 — Résultat : -2 000",[['7424',0,2000],['550',2000,0]]),
 E('v','2026-01-10','Vente',[['1311',30000,0],['60012',0,30000]]),E('a','2026-02-01','Achat',[['70211',7000,0],['4100',0,7000]]),
 E('m','2026-03-01','Achat mobilier',[['3601',5000,0],['1111',0,5000]]),
 E('p','2026-03-02','Emprunt',[['1111',20000,0],['4201',0,20000]]),E('r','2026-04-02','Remboursement',[['4201',4000,0],['1111',0,4000]]),
 E('d','2026-05-01','Dotation',[['7424',3000,0],['396',0,3000]]),
 // cession : mobilier 10 000, amorti 4 000, vendu 7 500 → gain 1 500
 E('s','2026-06-01','Cession',[['1111',7500,0],['396',4000,0],['3601',0,10000],['6851',0,1500]]),
 E('q','2026-07-01','Dividendes',[['550',1000,0],['1111',0,1000]]),
 E('x','2026-07-02','Erreur',[['3601',999,0],['1111',0,999]],{cancelledBy:'y'}),E('y','2026-07-03','Contrepassation',[['1111',999,0],['3601',0,999]],{reversalOf:'x'}),
];
const n=(t)=>Number(String(t).replace(/[^0-9,-]/g,'').replace(',','.'));
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const {p,errs}=await boot(b,{settings:{companyName:'T',currency:'HTG',planComptable:'pcn',lastClosingDate:'2025-09-30',lockDate:'2025-09-30'},primary:true,cats:{accounts:acc,entries},pageInit});
const T=(i)=>p.locator('[data-testid="'+i+'"]');await p.waitForTimeout(1500);
await p.getByText('Rapports',{exact:false}).first().click();await p.waitForTimeout(1500);
await p.getByRole('button',{name:'Sources et emplois',exact:true}).click();await p.waitForTimeout(600);
const ligne=async(t)=>{const r=T('emplois').locator('tr').filter({hasText:t}).first();return await r.count()?n(await r.locator('td').nth(1).innerText()):null;};
for(const [t,v] of [['Bénéfice net',21500],['amortissements',3000],['résultat des cessions',-1500],["provenant de l'exploitation",23000],['Cessions d\'immobilisations',7500],['Emprunts à long terme',20000],['(A)',50500],['Acquisition — matériel de bureau',5000],['Dividendes',1000],['Remboursement',4000],['(B)',10000],['(C = A - B)',40500],['au début',90000],['à la fin',130500]]){const x=await ligne(t);ok(t+' : '+v,x===v,x);}
ok('aucun écart avec le bilan',(await T('emplois-ecart').count())===0);
await p.getByRole('button',{name:'Annexe',exact:true}).click();await p.waitForTimeout(800);
const fin=async(id)=>(await T(id).locator('tbody tr').last().locator('td').allInnerTexts()).slice(1).map(n);
ok('actif immobilisé : 10 000 + 5 000 - 10 000 = 5 000',(await fin('annexe-brut')).join()==='10000,5000,10000,5000',await fin('annexe-brut'));
ok('amortissements : 2 000 + 3 000 - 4 000 = 1 000',(await fin('annexe-amort')).join()==='2000,3000,4000,1000',await fin('annexe-amort'));
ok('valeur nette 4 000',n(await T('annexe-net').innerText())===4000,await T('annexe-net').innerText());
await T('annexe-texte-suretes').fill('Néant');await p.waitForTimeout(2500);
const st=await p.evaluate(()=>window.__srv.getCat('settings').annexePcn);
ok('texte libre enregistré',!!st&&st['apres-2025-09-30']&&st['apres-2025-09-30'].suretes==='Néant',st);
ok('aucune erreur',errs.length===0,errs.slice(0,2));
console.log(fails?fails+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(fails?1:0)})();
