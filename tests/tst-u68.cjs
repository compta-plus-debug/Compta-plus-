// v420 : au PCN, immobilisations, emprunts, devises et associés écrivent des comptes PCN ;
// aucun compte du plan actuel n'est ajouté au chargement. Plan actuel inchangé.
const {chromium}=require('playwright');const fs=require('fs');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const t=fs.readFileSync(__dirname+'/../src/72-plan-comptable-pcn.jsx','utf8');const s=t.indexOf('[',t.indexOf('=',t.indexOf('PLAN_COMPTABLE_PCN =')));
const PCN=eval(t.slice(s,t.indexOf('\n]',s)+2)).filter(a=>a.postable).map(({code,name,type})=>({code,name,type}));
const ACT=[{code:'512',name:'Banque',type:'Actif'},{code:'530',name:'Caisse',type:'Actif'},{code:'101',name:'Capital',type:'Capitaux propres'}];
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
for(const plan of ['pcn','actuel']){const pcn=plan==='pcn';
 const {p,errs}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG',planComptable:plan},primary:true,cats:{accounts:pcn?PCN:ACT,entries:[]},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 const T=(id)=>p.locator(`[data-testid="${id}"]`);const get=(c)=>p.evaluate((c)=>window.__srv.getCat(c)||[],c);
 const solde=async()=>{const m={};(await get('entries')).forEach(e=>e.lines.forEach(l=>m[l.account]=Math.round(((m[l.account]||0)+l.debit-l.credit)*100)/100));return m;};
 const codes=async()=>(await get('accounts')).map(a=>a.code);
 await p.getByText('Comptabilité',{exact:true}).first().click();await p.waitForTimeout(600);
 if(pcn){const c=await codes();const intrus=['370','39','6037','2154','28154','445','4456','110','457','512','530','151'].filter(x=>c.includes(x)&&!PCN.some(a=>a.code===x));ok('pcn : aucun compte du plan actuel ajouté au chargement',intrus.length===0&&c.length===PCN.length,[intrus,c.length,PCN.length]);}
 const group=async(g,tab)=>{await p.getByRole('button',{name:g,exact:true}).click();await p.waitForTimeout(300);await p.getByRole('button',{name:tab,exact:true}).click();await p.waitForTimeout(600);};
 // immobilisation à crédit puis dotations
 await group('Immobilisations & Provisions','Immobilisations');
 const champ=(l)=>p.locator(`label:text-is("${l}") + *`).first();
 await champ('Nom').fill('Machine');await champ("Date d'acquisition").fill('2026-01-05');await champ("Valeur d'origine").fill('60000');await champ("Durée d'amortissement (années)").fill('5');await champ('Règlement').selectOption('credit');
 await p.getByRole('button',{name:"+ Enregistrer l'immobilisation"}).click();await p.waitForTimeout(800);
 let e=await get('entries');const [imm,dette]=pcn?['351','4110']:['2154','404'];
 ok(plan+' : acquisition '+imm+' / '+dette,e.length===1&&e[0].lines.some(l=>l.account===imm&&l.debit===60000)&&e[0].lines.some(l=>l.account===dette&&l.credit===60000),e.map(x=>x.lines));
 await p.getByRole('button',{name:'Générer les dotations'}).click();await p.waitForTimeout(800);
 e=await get('entries');const [dot,am]=pcn?['7428','395']:['6811','28154'];
 ok(plan+' : dotation '+dot+' / '+am,e.length>1&&e[1].lines.some(l=>l.account===dot)&&e[1].lines.some(l=>l.account===am),e.slice(1,2).map(x=>x.lines));
 // emprunt
 await group('Immobilisations & Provisions','Emprunts');
 await T('loan-name').fill('Prêt');await T('loan-principal').fill('120000');await T('loan-rate').fill('12');await T('loan-start').fill('2026-01-10');await T('loan-first').fill('2026-02-10');await T('loan-count').fill('12');await T('loan-fees').fill('1200');
 let n=(await get('entries')).length;await T('loan-save').click();await p.waitForTimeout(900);
 e=await get('entries');const d=e[n]||{lines:[]};const dl=(c)=>d.lines.filter(l=>l.account===c).reduce((s,l)=>s+l.debit-l.credit,0);
 const [bq,fr,cap]=pcn?['1111','7511','4201']:['512','627','164'];
 ok(plan+' : déblocage '+bq+' / '+fr+' / '+cap,dl(bq)===118800&&dl(fr)===1200&&dl(cap)===-120000,d.lines);
 // première échéance
 if(!(await T('loan-pay').count())){await T('loan-toggle').first().click();await p.waitForTimeout(500);}await T('loan-pay').first().click();await p.waitForTimeout(400);
 n=(await get('entries')).length;await T('pay-save').click();await p.waitForTimeout(900);
 e=await get('entries');const pay=e[n]||{lines:[]};const int=pcn?'75101':'6611';
 ok(plan+' : échéance : capital '+cap+', intérêts '+int,pay.lines.some(l=>l.account===cap&&l.debit>0)&&pay.lines.some(l=>l.account===int&&l.debit===1200),pay.lines);
 // associé
 await group('Écritures','Associés (capital)');
 await p.locator('label:text-is("Associé") + select').selectOption('__new__');await p.waitForTimeout(300);
 await champ('Nom du nouvel associé').fill('Jean');await champ("Montant de l'apport").fill('5000');
 n=(await get('entries')).length;await p.getByRole('button',{name:/apport/i}).last().click();await p.waitForTimeout(900);
 e=await get('entries');const sub=pcn?'5412.1':'101.1',caisse=pcn?'101':'530';
 ok(plan+' : apport : '+caisse+' / '+sub,(e[n]||{lines:[]}).lines.some(l=>l.account===sub&&l.credit===5000)&&(e[n]||{lines:[]}).lines.some(l=>l.account===caisse&&l.debit===5000),(e[n]||{}).lines);
 // dollars : achat avec commission
 await group('Écritures','Opérations en devise');
 await T('fxc-usd-input').fill('100');await T('fxc-rate').fill('130');await T('fxc-fee').fill('50');
 n=(await get('entries')).length;await T('fxc-save').click();await p.waitForTimeout(900);
 e=await get('entries');const usd=pcn?'1121':'5124';
 ok(plan+' : achat de dollars sur '+usd+', commission '+fr,(e[n]||{lines:[]}).lines.some(l=>l.account===usd&&l.debit>0)&&(e[n]||{lines:[]}).lines.some(l=>l.account===fr&&l.debit===50),(e[n]||{}).lines);
 const c=await codes(),ms=await solde();const orph=Object.keys(ms).filter(x=>!c.includes(x));
 ok(plan+' : tous les comptes mouvementés existent',orph.length===0,orph);
 ok(plan+' : journal équilibré',Math.abs(Object.values(ms).reduce((a,b)=>a+b,0))<0.01,ms);
 ok(plan+' : aucune erreur de page',errs.length===0,errs.slice(0,3));
}
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
