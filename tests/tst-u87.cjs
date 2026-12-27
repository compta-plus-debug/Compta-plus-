// v442 (compte 775 depuis la v443, les comptes de change étant désormais toujours présents) : un compte mouvementé absent du plan reste compté dans le résultat et le bilan, avec un avertissement.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
const pageInit=new Function("try{localStorage.clear()}catch(e){};");
const w=(p,n)=>p.waitForTimeout(n||1200);let f=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)f++};
const E=(id,date,label,a,b,m)=>({id,date,label,lines:[{account:a,debit:m,credit:0},{account:b,debit:0,credit:m}]});
(async()=>{const br=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
for(const avec of [false,true]){
 const accounts=[['101','Capital','Capitaux propres'],['512','Banque','Actif'],['5124','Banque USD','Actif']].concat(avec?[['775','Produits des cessions d\'éléments d\'actif','Produit']]:[]).map(([code,name,type])=>({code,name,type}));
 const {p,errs}=await boot(br,{settings:{companyName:'N',currency:'HTG',planComptable:'actuel'},primary:true,cats:{accounts,entries:[E('a','2026-11-02','Apport','512','101',200000),E('b','2026-11-03','Achat USD','5124','512',130000),E('c','2026-11-30','Écart','5124','775',10000)]},pageInit});await w(p,5000);
 await p.getByText('Rapports et analyse',{exact:true}).first().click();await w(p);await p.getByRole('button',{name:/bilan/i}).first().click();await w(p);
 const vue=async(tag)=>{const t=(await p.evaluate(()=>document.body.innerText)).replace(/[\u202f\u00a0]/g,' ');
  ok(tag+' : résultat 10 000, sans écart',/Résultat de l'exercice\s+10 000/.test(t)&&!/Écart entre actif/.test(t),(t.match(/Résultat de l'exercice[^\n]*\n?[^\n]*/)||[])[0]);};
 await vue((avec?'compte présent':'compte absent')+', bilan simplifié');
 const c=p.getByRole('button',{name:/classé/i});if(await c.count()){await c.first().click();await w(p);await vue((avec?'compte présent':'compte absent')+', bilan classé');}
 const n=await p.locator('[data-testid="comptes-hors-plan"]').count();ok(avec?'aucun avertissement':'avertissement affiché',n===(avec?0:1),n);
 const enr=await p.evaluate(()=>window.__srv.getCat('accounts'));ok('rien d\'ajouté au plan enregistré avec la marque horsPlan',!enr.some(a=>a.horsPlan),null);
 ok('aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
console.log(f?f+' ÉCHEC(S)':'TOUT PASSE');await br.close();process.exit(f?1:0)})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
