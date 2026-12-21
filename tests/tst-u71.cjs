// v423 : textes d'aide des emprunts selon le plan (PCN : 4201, 4211, 504, 75101 ; plan actuel : 164, 168, 455, 6611).
const {chromium}=require('playwright');const fs=require('fs');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const t=fs.readFileSync(__dirname+'/../src/72-plan-comptable-pcn.jsx','utf8');const s=t.indexOf('[',t.indexOf('=',t.indexOf('PLAN_COMPTABLE_PCN =')));
const PCN=eval(t.slice(s,t.indexOf('\n]',s)+2)).filter(a=>a.postable).map(({code,name,type})=>({code,name,type}));
const ACT=[{code:'512',name:'Banque',type:'Actif'},{code:'530',name:'Caisse',type:'Actif'}];
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
for(const plan of ['pcn','actuel']){const pcn=plan==='pcn';
 const {p,errs}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG',planComptable:plan},primary:true,cats:{accounts:pcn?PCN:ACT,entries:[]},pageInit:new Function("try{localStorage.clear();sessionStorage.clear()}catch(e){}")});
 await p.getByText('Comptabilité',{exact:true}).first().click();await p.waitForTimeout(600);
 await p.getByRole('button',{name:'Immobilisations & Provisions',exact:true}).click();await p.waitForTimeout(300);await p.getByRole('button',{name:'Emprunts',exact:true}).click();await p.waitForTimeout(700);
 const tx=await p.evaluate(()=>document.body.innerText);const m=(tx.match(/emprunts bancaires au[^.]*\./)||[''])[0];
 if(pcn){ok('pcn : aide emprunt sans 164/168/455/6611',!/\b(164|168|455|6611)\b/.test(m)&&/4201/.test(m)&&/75101/.test(m),m);}
 else{ok('actuel : aide emprunt avec 164, 168, 455, 6611',/164/.test(m)&&/168/.test(m)&&/455/.test(m)&&/6611/.test(m),m);}
 ok(plan+' : aucune erreur de page',errs.length===0,errs.slice(0,3));
}
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
