// v436 : état des revenus et dépenses au format PCN (avec exercice précédent) et bilan au modèle PCN.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const E=(id,date,label,lines,x)=>({id,date,createdAt:date+'T10:00:00Z',label,lines:lines.map(([account,debit,credit])=>({account,debit,credit})),...(x||{})});
const pageInit=new Function("try{localStorage.removeItem('compta-plus-active-tab')}catch(e){};");
const acc=[['1111','Banque','Actif'],['201','Stock','Actif'],['3601','Matériel','Actif'],['396','Amortissement','Actif'],['4100','Fournisseurs','Passif'],['4201','Prêts','Passif'],['5412','Actions','Capitaux propres'],['550','BNR','Capitaux propres'],['60012','Ventes','Produit'],['609','Rabais','Produit'],['70211','Achats','Charge'],['7301','Salaires vendeurs','Charge'],['7401','Salaires admin','Charge'],['65051','Gain de change','Produit'],['75151','Perte de change','Charge'],['7601','Impôt','Charge'],['681','Extra','Produit']].map(([code,name,type])=>({code,name,type}));
const entries=[
 E('k','2025-01-05','Capital',[['1111',100000,0],['5412',0,100000]]),
 E('v0','2025-03-01','Vente N-1',[['1111',8000,0],['60012',0,8000]]),
 E('a0','2025-04-01','Achat N-1',[['70211',3000,0],['1111',0,3000]]),
 E('c0','2025-09-30',"Clôture de l'exercice au 2025-09-30 — Résultat : 5 000",[['60012',8000,0],['70211',0,3000],['550',0,5000]]),
 E('v','2026-01-10','Vente',[['1111',20000,0],['60012',0,20000]]),E('r','2026-01-11','Rabais',[['609',1000,0],['1111',0,1000]]),
 E('a','2026-02-01','Achat',[['70211',7000,0],['4100',0,7000]]),
 E('s1','2026-03-01','Salaire vente',[['7301',2000,0],['1111',0,2000]]),E('s2','2026-03-02','Salaire admin',[['7401',1500,0],['1111',0,1500]]),
 E('g','2026-04-01','Gain',[['1111',300,0],['65051',0,300]]),E('p','2026-04-02','Perte',[['75151',100,0],['1111',0,100]]),
 E('x','2026-05-01','Extra',[['1111',400,0],['681',0,400]]),E('i','2026-06-01','Impôt',[['7601',900,0],['1111',0,900]]),
 E('m','2026-06-02','Matériel',[['3601',5000,0],['4201',0,5000]]),
];
const n=(t)=>Number(String(t).replace(/[^0-9,-]/g,'').replace(',','.'));
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const {p,errs}=await boot(b,{settings:{companyName:'T',currency:'HTG',planComptable:'pcn',lastClosingDate:'2025-09-30',lockDate:'2025-09-30'},primary:true,cats:{accounts:acc,entries},pageInit});
const T=(i)=>p.locator('[data-testid="'+i+'"]');await p.waitForTimeout(1500);
await p.getByText('Rapports',{exact:false}).first().click();await p.waitForTimeout(1500);
ok('état au format PCN affiché',(await T('erd').count())===1);
const lire=async(k,t)=>{const c=await T('erd-'+k+'-'+(t||'s')).locator('td').allInnerTexts();return [n(c[1]),c[2]===undefined?null:n(c[2])];};
const attendu={revenusNets:[19000,8000,'s'],cout:[7000,3000,'s'],brut:[12000,5000,'T'],vente:[2000,0,'s'],admin:[1500,0,'s'],exploitation:[8500,5000,'T'],autresRevenus:[300,0,'s'],autresFrais:[100,0,'s'],avantImpot:[8700,5000,'T'],impot:[900,0,'s'],avantExtra:[7800,5000,'s'],extraRevenus:[400,0,'s'],net:[8200,5000,'T']};
for(const [k,[c,pr,t]] of Object.entries(attendu)){const v=await lire(k,t);ok(k+' : '+c+' / '+pr,v[0]===c&&v[1]===pr,v);}
await T('erd-exercice').selectOption('2025-09-30');await p.waitForTimeout(500);
const v=await lire('net','T');ok('exercice clos choisi : bénéfice net 5 000, sans colonne précédente',v[0]===5000&&v[1]===null,v);
await p.getByRole('button',{name:/bilan/i}).first().click();await p.waitForTimeout(800);
const cl=p.getByRole('button',{name:/classé/i});if(await cl.count())await cl.first().click();await p.waitForTimeout(800);
const txt=(await p.evaluate(()=>document.body.innerText)).toLowerCase();
ok('bilan : rubriques du modèle PCN',['actif à court terme','immobilisations corporelles','passif à court terme','passif à long terme','avoir des actionnaires'].every(x=>txt.includes(x)),txt.slice(0,900));
ok('bilan : aucun écart actif / passif',!txt.includes('écart entre actif et passif'));
ok('aucune erreur',errs.length===0,errs.slice(0,2));
console.log(fails?fails+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(fails?1:0)})();
