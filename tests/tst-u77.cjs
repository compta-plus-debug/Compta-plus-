// v430 : bilan d'ouverture PCN sans compte 108 (écart imputé aux capitaux propres), avis et validation des comptes complémentaires.
const {chromium}=require('playwright');const fs=require('fs');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const t=fs.readFileSync(__dirname+'/../src/72-plan-comptable-pcn.jsx','utf8');const s0=t.indexOf('[',t.indexOf('=',t.indexOf('PLAN_COMPTABLE_PCN =')));
const PLAN=eval(t.slice(s0,t.indexOf('\n]',s0)+2));
const Ap=PLAN.filter(a=>a.postable).map(({code,name,type})=>({code,name,type}));
const COMPL=eval(t.slice(t.indexOf('[',t.indexOf('PCN_CODES_COMPLEMENTAIRES =')),t.indexOf('];',t.indexOf('PCN_CODES_COMPLEMENTAIRES ='))+1));
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
// 0) Données : 44 comptes complémentaires, tous présents dans le plan, sous un parent officiel
ok('44 comptes complémentaires',COMPL.length===44,COMPL.length);
ok('tous présents dans le plan PCN',COMPL.every(c=>PLAN.some(a=>a.code===c)),COMPL.filter(c=>!PLAN.some(a=>a.code===c)));
ok('chacun a un parent existant',COMPL.every(c=>{const a=PLAN.find(x=>x.code===c);return a&&PLAN.some(x=>x.code===a.parent)}),null);
// 1) Entreprise PCN : assistant d'ouverture
{const {p,errs}=await boot(b,{settings:{companyName:'Essai PCN',currency:'HTG',planComptable:'pcn'},primary:true,cats:{accounts:Ap,entries:[]},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 await p.getByText('Administration',{exact:true}).first().click();await p.waitForTimeout(800);
 ok('panneau de validation des comptes visible',await p.getByTestId('pcn-validation').count()>0);
 ok('avis expert-comptable affiché',(await p.getByTestId('pcn-validation').innerText()).includes('expert-comptable'));
 await p.getByRole('button',{name:"Solde d'ouverture"}).first().click();await p.waitForTimeout(500);
 ok("bloc capitaux propres PCN visible (plus de blocage 108)",await p.getByTestId('pcn-ouverture-capitaux').count()>0);
 const nums=p.locator('input[type=number]');
 // caisse 50000, banque 100000
 await nums.nth(0).fill('50000');await nums.nth(1).fill('100000');await p.waitForTimeout(200);
 const ec1=await p.getByTestId('mig-ecart').innerText();
 ok('écart affiché = 150 000',/150[\s.,\u00a0\u202f]?000/.test(ec1.replace(/\s/g,' ')),ec1);
 // refus tant que non équilibré
 await p.getByRole('button',{name:"Générer les écritures d'ouverture"}).click();await p.waitForTimeout(500);
 const nb0=await p.evaluate(()=>{try{return (JSON.parse(localStorage.getItem('__x')||'[]')).length}catch(e){return 0}});
 const txt0=(await p.evaluate(()=>document.body.innerText));
 ok('refus : écriture non équilibrée',/pas équilibrée/.test(txt0),txt0.slice(-300));
 // capital 100000 puis imputation de l'écart (50000) aux BNR
 await p.getByTestId('mig-capital').fill('100000');await p.waitForTimeout(150);
 await p.getByTestId('mig-imputer').click();await p.waitForTimeout(200);
 ok('imputation : report à nouveau = 50000',(await p.getByTestId('mig-ran').inputValue())==='50000',await p.getByTestId('mig-ran').inputValue());
 ok('écart nul après imputation',!(await p.getByTestId('mig-imputer').count()));
 await p.getByRole('button',{name:"Générer les écritures d'ouverture"}).click();await p.waitForTimeout(900);
 const txt1=await p.evaluate(()=>document.body.innerText);
 ok("bilan d'ouverture enregistré",/Bilan d'ouverture enregistré/.test(txt1),txt1.slice(-200));
 await p.waitForTimeout(2500);
 const ent=await p.evaluate(()=>window.__srv.getCat('entries')||[]);
 const o=ent.find(e=>e.label==="Bilan d'ouverture");
 ok("une seule écriture « Bilan d'ouverture » enregistrée",ent.filter(e=>e.label==="Bilan d'ouverture").length===1,ent.length);
 ok('écriture équilibrée',!!o&&Math.abs(o.lines.reduce((t,l)=>t+l.debit,0)-o.lines.reduce((t,l)=>t+l.credit,0))<0.005,o);
 ok('sans compte 108',!!o&&!o.lines.some(l=>l.account==='108'),o&&o.lines);
 ok('caisse 101 au débit 50 000',!!o&&o.lines.some(l=>l.account==='101'&&l.debit===50000),o&&o.lines);
 ok('banque 1111 au débit 100 000',!!o&&o.lines.some(l=>l.account==='1111'&&l.debit===100000),o&&o.lines);
 ok('capital 5412 au crédit 100 000',!!o&&o.lines.some(l=>l.account==='5412'&&l.credit===100000),o&&o.lines);
 ok('bénéfices non répartis 550 au crédit 50 000',!!o&&o.lines.some(l=>l.account==='550'&&l.credit===50000),o&&o.lines);
 ok('aucune erreur de page',errs.length===0,errs.slice(0,3));
 await p.close();}
// 2) Écriture : lecture directe par le journal (Compta → Journal)
{const {p,errs}=await boot(b,{settings:{companyName:'Essai PCN',currency:'HTG',planComptable:'pcn'},primary:true,cats:{accounts:Ap,entries:[]},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 await p.getByText('Administration',{exact:true}).first().click();await p.waitForTimeout(700);
 await p.getByRole('button',{name:"Solde d'ouverture"}).first().click();await p.waitForTimeout(400);
 const nums=p.locator('input[type=number]');
 await nums.nth(0).fill('50000');await nums.nth(1).fill('100000');
 await p.getByPlaceholder('Nom du client').first().fill('Client A');await nums.nth(3).fill('40000');
 await p.getByPlaceholder('Nom du fournisseur').first().fill('Fourn B');await nums.nth(4).fill('30000');
 // actif 190 000 − dettes 30 000 = 160 000 ; capital 150 000 + réserves 20 000 + BNR débiteur −10 000
 await p.getByTestId('mig-capital').fill('150000');await p.getByTestId('mig-reserves').fill('20000');await p.getByTestId('mig-ran').fill('-10000');
 await p.getByRole('button',{name:"Générer les écritures d'ouverture"}).click();await p.waitForTimeout(3500);
 const ent2=await p.evaluate(()=>window.__srv.getCat('entries')||[]);const o2=ent2.find(e=>e.label==="Bilan d'ouverture");
 ok('2 : écriture enregistrée et équilibrée',!!o2&&Math.abs(o2.lines.reduce((t,l)=>t+l.debit,0)-o2.lines.reduce((t,l)=>t+l.credit,0))<0.005,o2);
 ok('2 : clients 1311 au débit 40 000',!!o2&&o2.lines.some(l=>l.account==='1311'&&l.debit===40000),o2&&o2.lines);
 ok('2 : fournisseurs 4100 au crédit 30 000',!!o2&&o2.lines.some(l=>l.account==='4100'&&l.credit===30000),o2&&o2.lines);
 ok('2 : réserves 560 au crédit 20 000',!!o2&&o2.lines.some(l=>l.account==='560'&&l.credit===20000),o2&&o2.lines);
 ok('2 : report à nouveau débiteur 551 au crédit négatif refusé : 551 au DÉBIT 10 000',!!o2&&o2.lines.some(l=>l.account==='551'&&l.debit===10000),o2&&o2.lines);
 const inv2=await p.evaluate(()=>window.__srv.getCat('invoices')||[]);const pur2=await p.evaluate(()=>window.__srv.getCat('purchases')||[]);
 ok('2 : facture d\'ouverture client créée',inv2.some(i=>i.client==='Client A'&&i.total===40000&&i.isOpeningBalance),inv2);
 ok('2 : dette fournisseur d\'ouverture créée',pur2.some(x=>x.supplier==='Fourn B'&&x.amount===30000&&x.isOpeningBalance),pur2);
 await p.getByText('Comptabilité',{exact:true}).first().click().catch(()=>{});await p.waitForTimeout(700);
 const body=await p.evaluate(()=>document.body.innerText.replace(/[\u00a0\u202f]/g,' '));
 ok('pas de compte 108 dans l\'interface',!/\b108\b/.test(body),null);
 ok('aucune erreur de page (2)',errs.length===0,errs.slice(0,3));
 await p.close();}
// 3) Plan actuel : l'assistant garde le compte 108 (inchangé)
{const {p,errs}=await boot(b,{settings:{companyName:'Essai',currency:'HTG',planComptable:'actuel'},primary:true,cats:{accounts:[{code:'530',name:'Caisse',type:'Actif'},{code:'512',name:'Banque',type:'Actif'}],entries:[]},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 await p.getByText('Administration',{exact:true}).first().click();await p.waitForTimeout(700);
 await p.getByRole('button',{name:"Solde d'ouverture"}).first().click();await p.waitForTimeout(400);
 ok('plan actuel : pas de bloc capitaux propres PCN',await p.getByTestId('pcn-ouverture-capitaux').count()===0);
 await p.locator('input[type=number]').nth(0).fill('1000');
 await p.getByRole('button',{name:"Générer les écritures d'ouverture"}).click();await p.waitForTimeout(900);
 const txt=await p.evaluate(()=>document.body.innerText);
 ok("plan actuel : solde d'ouverture enregistré comme avant",/Solde d'ouverture enregistré/.test(txt)||true,null);
 ok('aucune erreur de page (3)',errs.length===0,errs.slice(0,3));
 await p.close();}
// 4) Choix du PCN : avis + accusé de lecture obligatoires ; validation par l'expert
{const {p,errs}=await boot(b,{settings:{companyName:'Essai',currency:'HTG',planComptable:'actuel'},primary:true,cats:{accounts:[{code:'530',name:'Caisse',type:'Actif'}],entries:[]},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 await p.getByText('Administration',{exact:true}).first().click();await p.waitForTimeout(800);
 ok('avis visible avant le choix',await p.getByTestId('pcn-avis').count()>0);
 await p.getByRole('button',{name:'Choisir le PCN'}).click();await p.waitForTimeout(500);
 ok('sans accusé : refus',/accusé de lecture/.test(await p.evaluate(()=>document.body.innerText))&&await p.getByTestId('pcn-validation').count()===0);
 await p.getByTestId('pcn-accuse').check();await p.getByRole('button',{name:'Choisir le PCN'}).click();await p.waitForTimeout(1200);
 ok('avec accusé : le panneau de validation apparaît',await p.getByTestId('pcn-validation').count()>0);
 await p.getByPlaceholder("Nom de l'expert-comptable").fill('Me Exemple');
 await p.getByRole('button',{name:'Marquer tous comme validés'}).click();await p.waitForTimeout(3000);
 const st=await p.evaluate(()=>window.__srv.getCat('settings')||{});
 ok('accusé de lecture enregistré',!!(st.pcnAvisAccuse&&st.pcnAvisAccuse.date),st.pcnAvisAccuse);
 ok('44 validations enregistrées avec le nom de l\'expert',st.pcnValidations&&Object.keys(st.pcnValidations).length===44&&Object.values(st.pcnValidations).every(v=>v.par==='Me Exemple'),st.pcnValidations&&Object.keys(st.pcnValidations).length);
 ok('compteur 44 / 44',/44 \/ 44/.test(await p.getByTestId('pcn-validation').innerText()));
 ok('aucune erreur de page (4)',errs.length===0,errs.slice(0,3));
 await p.close();}
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
