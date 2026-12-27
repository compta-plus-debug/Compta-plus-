// v443 : les comptes de change (5124, 666, 766) sont toujours présents au plan actuel, jamais ajoutés au PCN.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
const pageInit=new Function("try{localStorage.clear()}catch(e){};");
const w=(p,n)=>p.waitForTimeout(n||1200);let f=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)f++};
const A=(l)=>l.map(([code,name,type])=>({code,name,type}));
const entries=[{id:'a',date:'2026-11-02',label:'Apport',lines:[{account:'512',debit:200000,credit:0},{account:'101',debit:0,credit:200000}]}];
(async()=>{const br=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const cas=async(tag,plan,accounts,verif)=>{const {p,errs}=await boot(br,{settings:{companyName:'N',currency:'HTG',planComptable:plan},primary:true,cats:{accounts,entries},pageInit});await w(p,6000);
 const acc=await p.evaluate(()=>window.__srv.getCat('accounts'));const ent=await p.evaluate(()=>window.__srv.getCat('entries'));
 const n=(c)=>acc.filter(a=>a.code===c);verif(n,acc);ok(tag+' : écritures inchangées',JSON.stringify(ent.map(e=>[e.id,e.date,e.label,e.lines]))===JSON.stringify(entries.map(e=>[e.id,e.date,e.label,e.lines])),ent);ok(tag+' : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();};
await cas('entreprise existante','actuel',A([['101','Capital','Capitaux propres'],['512','Banque','Actif']]),(n)=>{for(const c of ['5124','666','766'])ok('plan actuel : '+c+' ajouté et enregistré une seule fois',n(c).length===1,n(c));});
await cas('compte personnel','actuel',A([['101','Capital','Capitaux propres'],['512','Banque','Actif'],['5124','Ma banque à moi','Actif']]),(n)=>ok('5124 existant conservé tel quel',n('5124').length===1&&n('5124')[0].name==='Ma banque à moi',n('5124')));
const e2=entries;await cas('PCN','pcn',A([['1111','Banque Siège Social','Actif'],['5412','Actions ordinaires','Capitaux propres'],['512','Banque','Actif'],['101','Capital','Capitaux propres']]),(n)=>{for(const c of ['5124','666','766'])ok('PCN : '+c+' non ajouté',n(c).length===0,n(c));});
console.log(f?f+' ÉCHEC(S)':'TOUT PASSE');await br.close();process.exit(f?1:0)})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
