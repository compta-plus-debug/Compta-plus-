// v438 : livre d'inventaire (PCN) — inventaire, bilan et résultat transcrits, sans modification des écritures.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const E=(id,date,label,lines)=>({id,date,createdAt:date+'T10:00:00Z',label,lines:lines.map(([account,debit,credit])=>({account,debit,credit}))});
const pageInit=new Function("try{localStorage.removeItem('compta-plus-active-tab')}catch(e){};");
const acc=[['1111','Banque','Actif'],['1311','Clients','Actif'],['3601','Mobilier','Actif'],['396','Amort bureau','Actif'],['4100','Fournisseurs','Passif'],['5412','Actions','Capitaux propres'],['550','BNR','Capitaux propres'],['60012','Ventes','Produit'],['70211','Achats','Charge'],['7424','Dotations','Charge']].map(([code,name,type])=>({code,name,type}));
const entries=[
 E('k','2025-01-05','Capital',[['1111',100000,0],['5412',0,100000]]),E('m','2025-02-01','Mobilier',[['3601',10000,0],['1111',0,10000]]),
 E('v','2025-03-01','Vente',[['1311',30000,0],['60012',0,30000]]),E('a','2025-04-01','Achat',[['70211',7000,0],['4100',0,7000]]),
 E('d','2025-08-01','Dotation',[['7424',2000,0],['396',0,2000]]),
 E('c','2025-09-30',"Clôture de l'exercice au 2025-09-30 — Résultat : 21 000",[['60012',30000,0],['70211',0,7000],['7424',0,2000],['550',0,21000]]),
 E('z','2025-11-01','Après clôture',[['1111',500,0],['60012',0,500]]),
];
const invoices=[{id:'i1',date:'2025-03-01',client:'Client A',number:'F001',total:30000,paymentMode:'credit',status:'impayé',items:[]}];
const purchases=[{id:'p1',date:'2025-04-01',supplier:'Fourn B',label:'Lot',amount:7000,paymentMode:'credit',status:'impayé'}];
const products=[{id:1,code:'M1',name:'Riz',price:25,costPrice:100,type:'marchandise',stock:40}];
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
const {p,errs}=await boot(b,{settings:{companyName:'T',currency:'HTG',planComptable:'pcn',lastClosingDate:'2025-09-30',lockDate:'2025-09-30'},primary:true,cats:{accounts:acc,entries,invoices,purchases,products},pageInit});
const T=(i)=>p.locator('[data-testid="'+i+'"]');await p.waitForTimeout(1500);
await p.getByText('Rapports',{exact:false}).first().click();await p.waitForTimeout(1500);
await p.getByRole('button',{name:"Livre d'inventaire",exact:true}).click();await p.waitForTimeout(800);
const avant=JSON.stringify(await p.evaluate(()=>window.__srv.getCat('entries')));
const txt=async(i)=>(await T(i).innerText()).replace(/[\u00a0\u202f]/g,' ');
let t=await txt('livre-brouillon');
ok('total actif 128 000',/TOTAL DE L'ACTIF\s+128 000/.test(t),t.slice(-900));
ok('total passif 128 000',/TOTAL DU PASSIF\s+128 000/.test(t),t.slice(-900));
ok('bénéfice net 21 000',/Bénéfice net[^\n]*21 000/.test(t),t.slice(-200));
ok('créance et dette détaillées',/Client A/.test(t)&&/Fourn B/.test(t));
ok('écriture postérieure exclue',!/128 500/.test(t));
await T('livre-comptage').locator('summary').click();await T('livre-qte-1').fill('38');await p.waitForTimeout(400);
t=await txt('livre-brouillon');ok('quantité comptée valorisée 3 800',/Riz\s+40\s+38\s+100 G\s+3 800 G/.test(t),(t.match(/.*Riz.*/)||[])[0]);
await T('livre-transcrire').click();await T('livre-confirmer').click();await p.waitForTimeout(2500);
let l=await p.evaluate(()=>window.__srv.getCat('settings').livreInventaire);
ok('transcription enregistrée',!!l&&l.length===1&&l[0].exercice==='2025-09-30'&&l[0].ecart===0,l&&l.length);
await T('livre-voir-1').click();await p.waitForTimeout(300);
ok('relecture figée',/38/.test(await txt('livre-lecture')));
await T('livre-transcrire').click();await T('livre-confirmer').click();await p.waitForTimeout(2500);
l=await p.evaluate(()=>window.__srv.getCat('settings').livreInventaire);
ok('correction : ajout sans écraser',l.length===2&&/remplacée/.test(await txt('livre-transcriptions')),l.length);
ok('aucune écriture modifiée',avant===JSON.stringify(await p.evaluate(()=>window.__srv.getCat('entries'))));
await T('livre-exercice').selectOption('cours');await p.waitForTimeout(400);
ok('exercice en cours : pas de transcription',(await T('livre-transcrire').count())===0);
const D='/tmp/pdfdeps/node_modules/';
if(require('fs').existsSync(D)){await p.addScriptTag({path:D+'jspdf/dist/jspdf.umd.min.js'});await p.addScriptTag({path:D+'jspdf-autotable/dist/jspdf.plugin.autotable.min.js'});
const [dl]=await Promise.all([p.waitForEvent('download',{timeout:8000}),T('livre-pdf-1').click()]);await dl.saveAs('/tmp/livre.pdf');ok('PDF produit',true);}
ok('aucune erreur',errs.length===0,errs.slice(0,2));
console.log(fails?fails+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(fails?1:0)})();
