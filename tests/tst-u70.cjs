// v422 : plan actuel conforme au PCG pour les nouvelles écritures ; continuité des comptes de bilan déjà mouvementés.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const g=(p,t)=>p.locator('[data-testid="'+t+'"]');
const ACT=[{code:'512',name:'Banque',type:'Actif'},{code:'530',name:'Caisse',type:'Actif'}];
const vieux={id:1,date:'2026-02-01',createdAt:'2026-02-01T10:00:00Z',label:'Ancien achat de dollars',lines:[{account:'5121',debit:1000,credit:0},{account:'512',debit:0,credit:1000}]};
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
for(const [nom,entries,usd] of [['entreprise neuve',[],'5124'],['entreprise avec 5121 mouvementé',[vieux],'5121']]){
 const {p,errs}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG'},primary:true,cats:{accounts:[...ACT,...(entries.length?[{code:'5121',name:'Banque USD',type:'Actif'}]:[])],entries},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 await p.getByText('Comptabilité',{exact:true}).first().click();await p.waitForTimeout(600);
 await p.getByRole('button',{name:'Écritures',exact:true}).click();await p.waitForTimeout(300);await p.getByRole('button',{name:'Opérations en devise',exact:true}).click();await p.waitForTimeout(600);
 await g(p,'fxc-usd-input').fill('100');await g(p,'fxc-rate').fill('130');await g(p,'fxc-save').click();await p.waitForTimeout(900);
 const e=await p.evaluate(()=>window.__srv.getCat('entries')||[]);const d=e[e.length-1]||{lines:[]};
 ok(nom+' : achat de dollars sur '+usd,e.length===entries.length+1&&d.lines.some(l=>l.account===usd&&l.debit===13000),d.lines);
 ok(nom+' : aucune erreur de page',errs.length===0,errs.slice(0,3));
}
for(const [sect,cats,tab,nature,code] of [['ong',{ong:[{type:'config',id:'cf',orgType:'ong'}]},'og',['honoraires','formation','transport','temporaires','energie'],['6226','6287','6251','6213','60614']]]){
 const {p,errs}=await boot(b,{settings:{companyName:'Asso',currency:'HTG'},primary:true,cats,pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}var S=window.__srv;S.tables.companies[0].plan_tier='assisted';S.tables.companies[0].sectors=['ong'];S.tables.companies[0].sectors_locked=true;")});
 await p.waitForTimeout(1500);await g(p,'og-tab-dons').click();await p.waitForTimeout(400);await g(p,'og-don-nature').selectOption('don');await g(p,'og-don-montant').fill('5000');await g(p,'og-don-nomlibre').fill('Un ami');await g(p,'og-don-enregistrer').click();await p.waitForTimeout(700);const fx=g(p,'og-apercu-fermer');if(await fx.count())await fx.click();await g(p,'og-tab-depenses').click();await p.waitForTimeout(500);
 for(let i=0;i<nature.length;i++){await g(p,'og-dep-nature').selectOption(nature[i]);await g(p,'og-dep-montant').fill(String(100+i));await g(p,'og-dep-enregistrer').click();await p.waitForTimeout(800);
  const e=await p.evaluate(()=>window.__srv.getCat('entries')||[]);const d=e[e.length-1]||{lines:[]};
  ok('ONG '+nature[i]+' → '+code[i],d.lines.some(l=>l.account===code[i]&&l.debit===100+i),d.lines);}
 const acc=await p.evaluate(()=>window.__srv.getCat('accounts').map(a=>a.code));
 ok('ONG : comptes créés avec les nouveaux codes',code.every(c=>acc.includes(c)),acc);
 ok('ONG : aucune erreur de page',errs.length===0,errs.slice(0,3));
}
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
