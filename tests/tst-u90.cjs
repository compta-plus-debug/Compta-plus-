// v445 : reprise PCN — tout échec reste affiché, et le contenu du fichier peut être collé.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
const pageInit=new Function("try{localStorage.clear()}catch(e){};");const w=(p,n)=>p.waitForTimeout(n||1200);
let f=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)f++};
const R={type:'compta-plus-reprise-pcn',v:1,societe:'A',dateCloture:'2026-11-30',lignes:[{code:'550',name:'Bénéfices',solde:-10000},{code:'1111',name:'Banque Siège Social',solde:70000},{code:'1121',name:'Banque Pays A',solde:140000},{code:'5412',name:'Actions',solde:-200000}],clients:[],fournisseurs:[]};
(async()=>{const br=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const ouvrir=async(init)=>{const r=await boot(br,{settings:{companyName:'N',currency:'HTG',planComptable:'pcn'},primary:true,cats:{entries:[]},pageInit:init||pageInit});const p=r.p;await w(p,5000);
 await p.getByText('Administration',{exact:true}).first().click();await w(p);await p.evaluate(()=>{window.confirm=()=>true});return r;};
const T=(p,i)=>p.locator('[data-testid="'+i+'"]');
const envoyer=async(p,contenu)=>{await T(p,'reprise-fichier').setInputFiles({name:'r.json',mimeType:'application/json',buffer:Buffer.from(contenu)});await w(p,900);};
{const {p,errs}=await ouvrir();
 await envoyer(p,'{"type":"autre"}');ok('fichier refusé : message visible',/n'est pas un fichier de reprise/.test(await T(p,'reprise-erreur').innerText())&&!(await T(p,'reprise-apercu').count()));
 await envoyer(p,'pas du json');ok('contenu illisible : message visible',(await T(p,'reprise-erreur').count())===1);
 await w(p,6000);ok('le message reste affiché',(await T(p,'reprise-erreur').count())===1);
 await envoyer(p,JSON.stringify(R));ok('bon fichier : aperçu, message effacé',(await T(p,'reprise-apercu').count())===1&&(await T(p,'reprise-erreur').count())===0);
 ok('aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
{const {p,errs}=await ouvrir();
 await p.evaluate(()=>{FileReader.prototype.readAsText=function(){setTimeout(()=>this.onerror&&this.onerror(),50)}});
 await envoyer(p,JSON.stringify(R));ok('lecture impossible sur le téléphone : message visible',/n'a pas permis de lire/.test(await T(p,'reprise-erreur').innerText()));
 await T(p,'reprise-coller-ouvrir').click();await T(p,'reprise-texte').fill(JSON.stringify(R,null,2).slice(0,80));await T(p,'reprise-texte-lire').click();await w(p,600);
 ok('collage incomplet refusé',/pas un fichier de reprise complet/.test(await T(p,'reprise-erreur').innerText()));
 await T(p,'reprise-texte').fill('\uFEFF'+JSON.stringify(R,null,2)+'\n');await T(p,'reprise-texte-lire').click();await w(p,600);
 ok('collage complet : aperçu',(await T(p,'reprise-apercu').count())===1);
 await T(p,'reprise-valider').click();await w(p,2500);
 const e=await p.evaluate(()=>window.__srv.getCat('entries'));
 ok('collage : écriture d\'ouverture au 2026-12-01, équilibrée',e.length===1&&e[0].date==='2026-12-01'&&e[0].lines.reduce((s,l)=>s+l.debit,0)===210000,e);
 ok('aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
console.log(f?f+' ÉCHEC(S)':'TOUT PASSE');await br.close();process.exit(f?1:0)})().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
