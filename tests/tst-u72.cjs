// v424 : cession d'immobilisation aux deux plans (écritures, plus ou moins-value, flux) ; menu « Vue d'ensemble financière » dans un espace de métier.
const {chromium}=require('playwright');const fs=require('fs');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const t=fs.readFileSync(__dirname+'/../src/72-plan-comptable-pcn.jsx','utf8');const s=t.indexOf('[',t.indexOf('=',t.indexOf('PLAN_COMPTABLE_PCN =')));
const PCN=eval(t.slice(s,t.indexOf('\n]',s)+2)).filter(a=>a.postable).map(({code,name,type})=>({code,name,type}));
const ACT=[{code:'512',name:'Banque',type:'Actif'},{code:'530',name:'Caisse',type:'Actif'},{code:'2183',name:'Matériel de bureau',type:'Actif'},{code:'28183',name:'Amort. matériel de bureau',type:'Actif'}];
const E=(id,lines)=>({id,date:'2026-01-01',createdAt:'2026-01-01T10:00:00Z',label:'e'+id,lines:lines.map(([account,debit,credit])=>({account,debit,credit}))});
const fn=(f)=>new Function('return ('+f.toString()+')()');
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
for(const plan of ['pcn','actuel']){const pcn=plan==='pcn';
 const A=pcn?{a:'3602',d:'396',bq:'1111'}:{a:'2183',d:'28183',bq:'512'};
 for(const cas of [{n:'plus-value',prix:'70000'},{n:'moins-value',prix:'20000'}]){
  const asset={id:1750000000123,name:'Ordinateur',categoryLabel:'Matériel de bureau et informatique',assetAccount:'2183',depreciationAccount:'28183',acquisitionDate:'2026-01-01',originalValue:60000,usefulLifeYears:3,method:'lineaire',accumulatedDepreciation:20000,lastDepreciationDate:'2026-12-01',createdAt:'2026-01-01T10:00:00Z'};
  const entries=[E(1,[[A.a,60000,0],[A.bq,0,60000]]),E(2,[[A.bq,100000,0],[pcn?'5412.1':'101',0,100000]]),E(3,[[pcn?'7424':'6811',20000,0],[A.d,0,20000]])];
  const accs=pcn?[...PCN,{code:'5412.1',name:'Capital',type:'Capitaux propres'}]:[...ACT,{code:'101',name:'Capital',type:'Capitaux propres'},{code:'6811',name:'Dotations',type:'Charge'}];
  const {p,errs}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG',planComptable:plan},primary:true,cats:{accounts:accs,entries,assets:[asset]},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
  await p.getByText('Comptabilité',{exact:true}).first().click();await p.waitForTimeout(600);
  await p.getByRole('button',{name:'Immobilisations & Provisions',exact:true}).click();await p.waitForTimeout(500);
  await p.locator('[data-testid="cession-bien"]').selectOption('1750000000123');
  await p.locator('[data-testid="cession-date"]').fill('2026-12-01');
  await p.locator('[data-testid="cession-prix"]').fill(cas.prix);
  await p.locator('[data-testid="cession-mode"]').selectOption(process.env.MODE||'banque');
  const ap=(await p.locator('[data-testid="cession-apercu"]').innerText()).replace(/[\u00a0\u202f]/g,' ');
  const att=cas.n==='plus-value'?/40[ .,]?000.*plus-value.*30[ .,]?000/:/40[ .,]?000.*moins-value.*20[ .,]?000/;
  ok(plan+' '+cas.n+' : aperçu',att.test(ap),ap);
  await p.locator('[data-testid="cession-enregistrer"]').click();await p.waitForTimeout(700);
  const tx=(await p.evaluate(()=>document.body.innerText)).replace(/[\u00a0\u202f]/g,' ');
  ok(plan+' '+cas.n+' : bien marqué cédé',/cédée le/.test(tx),null);
  ok(plan+' '+cas.n+' : formulaire retiré (plus de bien cédable)',!(await p.locator('[data-testid="cession-form"]').count()),null);
  // écritures : lecture du journal
  await p.getByRole('button',{name:'Écritures',exact:true}).first().click();await p.waitForTimeout(600);
  const jt=(await p.evaluate(()=>document.body.innerText)).replace(/[\u00a0\u202f]/g,' ');
  const codes=process.env.MODE==='creance'?(pcn?['171']:['462']):pcn?(cas.n==='plus-value'?['6851']:['7851']):['775','675'];
  ok(plan+' '+cas.n+' : comptes de cession au journal '+codes.join('/'),codes.every(c=>jt.includes(c)),jt.slice(0,300));
  ok(plan+' '+cas.n+' : aucune erreur de page',errs.length===0,errs.slice(0,3));
  await p.context().close().catch(()=>{});
 }
}
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
