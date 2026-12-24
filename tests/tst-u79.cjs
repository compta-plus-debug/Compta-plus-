// v433 : formulaire d'écriture sans compte prérempli ; entreprise PCN existante complétée des 7 comptes officiels.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const open=async(p)=>{await p.getByText('Comptabilité',{exact:false}).first().click();await p.waitForTimeout(900);};
const N=['20084','20085','20086','75102','75103','75104','75152'];
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
{const {p,errs}=await boot(b,{settings:{companyName:'T',currency:'HTG'},primary:true,cats:{entries:[]}});await open(p);
 const sel=p.locator('[data-testid="ligne-compte"]');
 ok('A : deux lignes sans compte',(await sel.count())===2&&(await sel.nth(0).inputValue())===''&&(await sel.nth(1).inputValue())==='');
 const lib=p.locator('label:has-text("Libellé") + input, input[placeholder*="ex"]').first();await lib.fill('Essai');
 const num=p.locator('[data-testid="ligne-compte"] + input');
 await num.nth(0).fill('100');await p.locator('[data-testid="ligne-compte"] + input + input').nth(1).fill('100');
 await p.getByRole('button',{name:/Enregistrer l.écriture/}).click();await p.waitForTimeout(900);
 ok('A : refus sans compte',/Choisissez un compte sur chaque ligne/.test(await p.locator('body').innerText())&&((await p.evaluate(()=>window.__srv.getCat('entries')||[])).length===0));
 await sel.nth(0).selectOption('530');await sel.nth(1).selectOption('512');await p.waitForTimeout(900);
 await p.getByRole('button',{name:/Enregistrer l.écriture/}).click();await p.waitForTimeout(1800);
 const e=await p.evaluate(()=>window.__srv.getCat('entries')||[]);
 ok('A : écriture enregistrée avec les comptes choisis',e.length===1&&e[0].lines.map(l=>l.account).join()==='530,512',e);
 ok('A : après saisie, de nouveau aucun compte',(await sel.nth(0).inputValue())==='');
 ok('A : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
{const chart=[{code:'101',name:'Caisse Siège Social',type:'Actif'},{code:'1111',name:'Banque siège social',type:'Actif'}];
 const {p,errs}=await boot(b,{settings:{companyName:'T',currency:'HTG',planComptable:'pcn'},primary:true,cats:{accounts:chart,entries:[]}});await p.waitForTimeout(2000);
 const a=await p.evaluate(()=>window.__srv.getCat('accounts')||[]);
 ok('B : les 7 comptes ajoutés à l\'entreprise PCN',N.every(c=>a.filter(x=>x.code===c).length===1),a.map(x=>x.code));
 ok('B : comptes existants conservés',a.some(x=>x.code==='101')&&a.some(x=>x.code==='1111'));
 ok('B : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
{const {p}=await boot(b,{settings:{companyName:'T',currency:'HTG'},primary:true,cats:{entries:[]}});await p.waitForTimeout(2000);
 const a=await p.evaluate(()=>window.__srv.getCat('accounts')||[]);
 ok('C : plan actuel non touché',!a.some(x=>N.includes(x.code)));await p.close();}
console.log(fails?fails+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(fails?1:0)})();
