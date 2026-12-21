// v419 : au PCN, les modules sectoriels écrivent des comptes PCN ou refusent ; libellés selon le plan.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const g=(p,t)=>p.locator('[data-testid="'+t+'"]');
const mk=(plan)=>new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}var S=window.__srv;S.tables.companies[0].plan_tier='assisted';S.tables.companies[0].sectors=['ong'];S.tables.companies[0].sectors_locked=true;");
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const open=async(plan)=>{const A=await boot(b,{settings:{companyName:'Asso',currency:'HTG',planComptable:plan},primary:true,cats:{ong:[{type:'config',id:'cf',orgType:'ong'}]},pageInit:mk(plan)});await A.p.waitForTimeout(1600);return A;};
const jour=async(p)=>p.evaluate(()=>window.__srv.getCat('entries')||[]);
for(const [plan,don,com] of [['pcn','6512','7311'],['actuel','7581','6231']]){
 const {p,errs}=await open(plan);
 await g(p,'og-tab-dons').click();await p.waitForTimeout(400);
 await g(p,'og-don-nature').selectOption('don');await g(p,'og-don-montant').fill('500');await g(p,'og-don-nomlibre').fill('Un ami');await g(p,'og-don-enregistrer').click();await p.waitForTimeout(700);
 let e=await jour(p);ok(plan+' : don crédité en '+don,e.length===1&&e[0].lines.some(l=>l.account===don&&l.credit===500),e.map(x=>x.lines));
 const close=g(p,'og-apercu-fermer');if(await close.count())await close.click();
 await g(p,'og-tab-depenses').click();await p.waitForTimeout(400);
 await g(p,'og-dep-nature').selectOption('communication');await g(p,'og-dep-montant').fill('100');await g(p,'og-dep-enregistrer').click();await p.waitForTimeout(700);
 e=await jour(p);ok(plan+' : communication débitée en '+com,e.length===2&&e[1].lines.some(l=>l.account===com&&l.debit===100),e.map(x=>x.lines));
 await g(p,'og-dep-nature').selectOption('activites');await g(p,'og-dep-montant').fill('80');await g(p,'og-dep-enregistrer').click();await p.waitForTimeout(700);
 e=await jour(p);
 if(plan==='pcn')ok('pcn : fournitures sans compte validé : refusé, rien d\'écrit',e.length===2,e.map(x=>x.lines));
 else ok('actuel : fournitures débitées en 6041',e.length===3&&e[2].lines.some(l=>l.account==='6041'),e.map(x=>x.lines));
 ok(plan+' : aucune erreur de page',errs.length===0,errs);
}
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
