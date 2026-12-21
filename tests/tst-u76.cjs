// v427 : verrou d'onglet sans fausse alerte au rechargement ; retour au module après rechargement (administrateur de plateforme).
const {chromium}=require('playwright');const fs=require('fs');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const reboot=async(p,pageInit)=>{await p.reload();
 await p.addScriptTag({content:fs.readFileSync(__dirname+'/tst-shim.js','utf8')});await p.addScriptTag({content:fs.readFileSync(__dirname+'/tst-fake.js','utf8')});
 await p.evaluate(pageInit);
 await p.evaluate(()=>{const S=window.__srv;S.setCat('settings',{companyName:'X'});S.tables.company_members[0].is_primary_admin=true;window.__today=null;});
 await p.addScriptTag({content:fs.readFileSync(__dirname+'/../docs/app.min.js','utf8')});await p.waitForTimeout(3500);};
const lockScreen=async(p)=>(await p.getByText('Compta+ est déjà ouvert',{exact:false}).count())>0;
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
// 1) Verrou laissé par une page rechargée (plus de pouls) : l'écran disparaît seul
{const {p,errs}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG'},primary:true,pageInit:new Function("try{localStorage.setItem('compta-plus-active-tab',JSON.stringify({id:'ancien',ts:Date.now()}))}catch(e){}")});
 await p.waitForTimeout(500);
 const d=await lockScreen(p);
 await p.waitForTimeout(4200);
 ok('verrou périmé : l\'écran « déjà ouvert » disparaît seul',!(await lockScreen(p)),{apparuAuDebut:d});
 ok('verrou périmé : aucune erreur de page',errs.length===0,errs.slice(0,3));
 await p.close();}
// 2) Vrai second onglet (le propriétaire bat son pouls) : l'écran reste
{const init="try{localStorage.setItem('compta-plus-active-tab',JSON.stringify({id:'autre',ts:Date.now()}));setInterval(function(){localStorage.setItem('compta-plus-active-tab',JSON.stringify({id:'autre',ts:Date.now()}))},800)}catch(e){}";
 const {p}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG'},primary:true,pageInit:new Function(init)});
 await p.waitForTimeout(5000);
 ok('vrai second onglet : l\'écran reste affiché',await lockScreen(p));
 await p.close();}
// 3) Libération du verrou quand la page se ferme
{const {p}=await boot(b,{settings:{companyName:'Essai SA',currency:'HTG'},primary:true,pageInit:new Function("try{localStorage.removeItem('compta-plus-active-tab')}catch(e){}")});
 await p.waitForTimeout(600);
 const avant=await p.evaluate(()=>localStorage.getItem('compta-plus-active-tab'));
 await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
 const apres=await p.evaluate(()=>localStorage.getItem('compta-plus-active-tab'));
 ok('pagehide : le verrou est libéré',!!avant&&apres===null,{avant,apres});
 await p.close();}
// 4) Administrateur de plateforme : après rechargement, on ne revient pas à l'écran des blocs
{const init=()=>{const S=window.__srv;S.tables.platform_admins=[{email:'a@x.com'}];S.tables.announcements=[];S.tables.announcement_reads=[];try{localStorage.removeItem('compta-plus-active-tab')}catch(e){}};
 const {p,errs}=await boot(b,{settings:{companyName:'X'},primary:true,pageInit:new Function('('+init.toString()+')()')});
 const surBlocs=async()=>(await p.getByText('Ouvrir mon entreprise',{exact:false}).count())>0;
 ok('administrateur : l\'écran des blocs s\'affiche au départ',await surBlocs());
 await p.getByText('Centre de gestion',{exact:false}).first().click();await p.waitForTimeout(1200);
 ok('administrateur : on a quitté l\'écran des blocs',!(await surBlocs()));
 await reboot(p,new Function('('+init.toString()+')()'));
 ok('après rechargement : on est toujours dans le Centre de gestion',(await p.getByText('Centre de gestion',{exact:false}).count())>0&&!(await surBlocs()),null);
 ok('après rechargement : pas de retour à l\'écran des blocs',!(await surBlocs()));
 ok('après rechargement : aucune erreur de page',errs.length===0,errs.slice(0,3));
 await p.evaluate(()=>{sessionStorage.removeItem('compta_landing_left');sessionStorage.removeItem('compta_last_active')});
 await reboot(p,new Function('('+init.toString()+')()'));
 ok('témoin : sans mémoire de l\'onglet, l\'écran des blocs revient',await surBlocs());
 await p.close();}
await b.close();console.log(fails===0?'fails=0 TOUT PASSE':'fails='+fails);process.exit(fails?1:0);})();
