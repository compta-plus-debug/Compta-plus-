// v444 : « Exercices clos » — le bilan reprend le résultat (il était fixé à 0), avant et après clôture.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
const pageInit=new Function("try{localStorage.clear()}catch(e){};");const w=(p,n)=>p.waitForTimeout(n||1200);
let f=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)f++};
const E=(id,date,label,a,b,m)=>({id,date,label,lines:[{account:a,debit:m,credit:0},{account:b,debit:0,credit:m}]});
const accounts=[['101','Capital','Capitaux propres'],['110','Report à nouveau','Capitaux propres'],['512','Banque','Actif'],['5124','Banque USD','Actif'],['766','Gains de change','Produit'],['666','Pertes de change','Charge']].map(([code,name,type])=>({code,name,type}));
const base=[E('a','2026-11-02','Apport','512','101',200000),E('b','2026-11-03','Achat USD','5124','512',130000),E('c','2026-11-30','Écart','5124','766',10000)];
(async()=>{const br=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const cas=async(tag,entries,lockDate,attendus)=>{const {p,errs}=await boot(br,{settings:{companyName:'N',currency:'HTG',planComptable:'actuel',lockDate},primary:true,cats:{accounts,entries},pageInit});await w(p,5000);
 await p.getByText('Comptabilité',{exact:true}).first().click();await w(p);await p.getByText('Clôture',{exact:true}).first().click();await w(p);await p.getByText('Exercices clos',{exact:true}).first().click();await w(p);
 for(const [option,res] of attendus){const s=p.locator('[data-testid="exo-select"]');await s.selectOption({index:option});await w(p);
  const t=(await p.locator('[data-testid="exo-bilan"]').innerText()).replace(/[\u202f\u00a0]/g,' ');
  ok(tag+' (choix '+option+') : résultat '+res+', sans écart',new RegExp("Résultat de l'exercice\\s+"+res+"(?![\\d ]*\\d)").test(t)&&!/Écart entre actif/.test(t),t);}
 ok(tag+' : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();};
await cas('avant clôture',base,'',[[0,'10 000']]);
const cl={id:'z',date:'2026-11-30',label:'Clôture de l\'exercice au 2026-11-30',isClosing:true,closing:true,lines:[{account:'766',debit:10000,credit:0},{account:'110',debit:0,credit:10000}]};
await cas('après clôture',base.concat([cl]),'2026-11-30',[[0,'0'],[1,'0']]);
console.log(f?f+' ÉCHEC(S)':'TOUT PASSE');await br.close();process.exit(f?1:0)})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
