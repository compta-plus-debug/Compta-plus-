// v432 : facture à crédit avec encaissement (cas F0029) : régénération sans doublon ; rattachement d'une écriture saisie à la main.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
const g=(p,t)=>p.locator('[data-testid="'+t+'"]');
const L=(id,name,qty,price,tax)=>({productId:id,name,qty,price,discountPct:0,discountAmt:0,subtotal:qty*price,tva:0,taxAmount:tax||0});
const F29=()=>({id:'f29',number:'F0029',date:'2026-11-28',client:'Jacques',lines:[L(1700000000001,'Riz',50,100,500),L(1700000000002,'Conseil',5,500,0)],globalDiscountAmount:0,fees:[],totalHT:7500,totalTax:500,total:8000,paymentMode:'credit',status:'partielle',payments:[{id:'p1',date:'2026-11-28',amount:5000,account:'530'}]});
const core=(e)=>JSON.stringify({id:e.id,date:e.date,label:e.label,lines:e.lines,invoiceId:e.invoiceId||null,cancelledBy:e.cancelledBy||null});
const bal=(e)=>Math.abs(e.lines.reduce((s,l)=>s+l.debit-l.credit,0))<0.001;
const S={companyName:'Test',currency:'HTG',taxAccount:'445'};
const open=async(p)=>{await p.getByText('Comptabilité',{exact:false}).first().click();await p.waitForTimeout(900);};
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
// A) ni vente ni encaissement au journal
{const {p,errs}=await boot(b,{settings:S,primary:true,cats:{invoices:[F29()],entries:[]}});await open(p);
 ok('A : 1 écart signalé',/1 écart détecté/.test(await p.locator('body').innerText()));
 ok('A : bouton de régénération proposé malgré l\'encaissement',(await g(p,'repair-missing-entries').count())===1);
 await g(p,'repair-missing-entries').click();await p.waitForTimeout(1800);
 const ent=await p.evaluate(()=>window.__srv.getCat('entries')||[]);
 const v=ent.find(e=>e.invoiceId==='f29'),pe=ent.find(e=>e.regeneratedFor==='f29');
 ok('A : 2 écritures (vente + encaissement)',ent.length===2,ent.length);
 ok('A : vente 411 D 8000 / 707 C 5000 / 706 C 2500 / 445 C 500',!!v&&bal(v)&&v.lines.some(l=>l.account==='411'&&l.debit===8000)&&v.lines.some(l=>l.account==='707'&&l.credit===5000)&&v.lines.some(l=>l.account==='706'&&l.credit===2500)&&v.lines.some(l=>l.account==='445'&&l.credit===500),v);
 ok('A : la vente ne touche PAS la caisse',!!v&&!v.lines.some(l=>l.account==='530'));
 ok('A : encaissement 530 D 5000 / 411 C 5000, daté 28/11, sans invoiceId',!!pe&&!pe.invoiceId&&pe.date==='2026-11-28'&&pe.lines.some(l=>l.account==='530'&&l.debit===5000)&&pe.lines.some(l=>l.account==='411'&&l.credit===5000),pe);
 const s411=ent.reduce((t,e)=>t+e.lines.filter(l=>l.account==='411').reduce((x,l)=>x+l.debit-l.credit,0),0);
 ok('A : solde client = reste dû 3000',s411===3000,s411);
 ok('A : écart disparu',/aucun écart détecté/.test(await p.locator('body').innerText()));
 ok('A : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
// B) l'encaissement est déjà au journal : pas de doublon
{const pay={id:'e-pay',date:'2026-11-28',createdAt:'2026-11-28T10:00:00Z',label:'Encaissement partiel F0029 — Jacques',lines:[{account:'530',debit:5000,credit:0},{account:'411',debit:0,credit:5000}]};
 const {p}=await boot(b,{settings:S,primary:true,cats:{invoices:[F29()],entries:[pay]}});await open(p);
 await g(p,'repair-missing-entries').click();await p.waitForTimeout(1800);
 const ent=await p.evaluate(()=>window.__srv.getCat('entries')||[]);
 ok('B : seule la vente est ajoutée (2 écritures au total)',ent.length===2&&ent.filter(e=>e.id==='e-pay').length===1&&!ent.some(e=>e.regeneratedFor),ent.length);
 ok('B : encaissement existant inchangé',core(ent.find(e=>e.id==='e-pay'))===core(pay));await p.close();}
// C) vente comptant avec encaissements : refus
{const f=F29();f.paymentMode='caisse';
 const {p}=await boot(b,{settings:S,primary:true,cats:{invoices:[f],entries:[]}});await open(p);
 ok('C : pas de bouton de régénération',(await g(p,'repair-missing-entries').count())===0);
 await p.getByRole('button',{name:'Voir le détail'}).click();await p.waitForTimeout(300);
 ok('C : motif affiché',/vente réglée comptant/.test(await p.locator('body').innerText()));await p.close();}
// D) rattachement d'une écriture saisie à la main (écriture scellée jamais modifiée)
{const man={id:'e-man',date:'2026-12-22',createdAt:'2026-12-22T06:20:13Z',label:'Vente de marchandises',lines:[{account:'411',debit:8000,credit:0},{account:'707',debit:0,credit:5000},{account:'706',debit:0,credit:2500},{account:'445',debit:0,credit:500}]};
 const autre={id:'e-aut',date:'2026-12-01',createdAt:'2026-12-01T06:20:13Z',label:'Autre vente',lines:[{account:'411',debit:7000,credit:0},{account:'707',debit:0,credit:7000}]};
 const {p,errs}=await boot(b,{settings:S,primary:true,cats:{invoices:[F29()],entries:[man,autre]}});await open(p);
 ok('D : alerte présente',/1 écart détecté/.test(await p.locator('body').innerText()));
 await p.getByRole('button',{name:'Voir le détail'}).click();await p.waitForTimeout(300);
 ok('D : pas de bouton de régénération (risque de doublon de la vente saisie à la main)',(await g(p,'repair-missing-entries').count())===0&&/rattachez-la à la facture/.test(await p.locator('body').innerText()));
 await g(p,'attach-open').click();await p.waitForTimeout(200);
 const opts=await g(p,'attach-select').locator('option').allInnerTexts();
 ok('D : seule l\'écriture de 8 000 est proposée',opts.some(o=>/8[\s\u00a0\u202f.,]?000/.test(o))&&!opts.some(o=>/7[\s\u00a0\u202f.,]?000/.test(o)),opts);
 await g(p,'attach-select').selectOption('e-man');await g(p,'attach-confirm').click();await p.waitForTimeout(1800);
 const inv=await p.evaluate(()=>window.__srv.getCat('invoices')||[]),ent=await p.evaluate(()=>window.__srv.getCat('entries')||[]);
 ok('D : lien enregistré dans la facture',(inv.find(i=>i.id==='f29')||{}).linkedEntryIds&&inv.find(i=>i.id==='f29').linkedEntryIds[0]==='e-man',inv);
 ok('D : écriture scellée NON modifiée',core(ent.find(e=>e.id==='e-man'))===core(man));
 ok('D : alerte levée',/aucun écart détecté/.test(await p.locator('body').innerText()));
 ok('D : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
// E) l'écriture rattachée est contrepassée : l'alerte revient
{const man={id:'e-man',date:'2026-12-22',createdAt:'x',label:'Vente de marchandises',cancelledBy:'e-rev',lines:[{account:'411',debit:8000,credit:0},{account:'707',debit:0,credit:8000}]};
 const rev={id:'e-rev',date:'2026-12-22',createdAt:'y',label:'Contrepassation — Vente de marchandises',reversalOf:'e-man',lines:[{account:'411',debit:0,credit:8000},{account:'707',debit:8000,credit:0}]};
 const f=F29();f.linkedEntryIds=['e-man'];
 const {p}=await boot(b,{settings:S,primary:true,cats:{invoices:[f],entries:[man,rev]}});await open(p);
 ok('E : rattachement contrepassé → l\'écart réapparaît',/1 écart détecté/.test(await p.locator('body').innerText()));await p.close();}
// G) identifiant NUMÉRIQUE (écriture saisie à la main sur le vrai site) : le rattachement doit fonctionner ; pas de débordement à l'écran
{const man={id:1766397613000,date:'2026-12-22',createdAt:'2026-12-22T06:20:13Z',label:'Vente de marchandises',lines:[{account:'411',debit:8000,credit:0},{account:'707',debit:0,credit:5000},{account:'706',debit:0,credit:2500},{account:'445',debit:0,credit:500}]};
 const {p,errs}=await boot(b,{settings:S,primary:true,cats:{invoices:[F29()],entries:[man]}});await open(p);
 await p.getByRole('button',{name:'Voir le détail'}).click();await p.waitForTimeout(300);
 await g(p,'attach-open').click();await p.waitForTimeout(200);
 const deb=await p.evaluate(()=>{const e=document.querySelector('[data-testid="attach-select"]');let n=e;while(n&&n!==document.body){if(n.scrollWidth>n.clientWidth+1&&getComputedStyle(n).overflowX==='visible'&&n.getBoundingClientRect().right>window.innerWidth+1)return 'deborde';n=n.parentElement}return document.documentElement.scrollWidth>window.innerWidth+1?'page':'ok'});
 ok('G : pas de débordement horizontal (ordinateur)',deb==='ok',deb);
 await g(p,'attach-select').selectOption({index:1});await g(p,'attach-confirm').click();await p.waitForTimeout(1800);
 const inv=await p.evaluate(()=>window.__srv.getCat('invoices')||[]);
 ok('G : rattachement effectif avec identifiant numérique',((inv.find(i=>i.id==='f29')||{}).linkedEntryIds||[]).length===1,inv);
 ok('G : alerte levée',/aucun écart détecté/.test(await p.locator('body').innerText()));
 ok('G : aucune erreur',errs.length===0,errs.slice(0,2));await p.close();}
// F) invoice à crédit entièrement encaissée : l'écriture d'encaissement (même montant) ne bloque pas la régénération de la vente
{const f=F29();f.payments=[{id:'p1',date:'2026-11-28',amount:8000,account:'530'}];f.status='payée';
 const pay={id:'e-pay',date:'2026-11-28',createdAt:'x',label:'Encaissement F0029 — Jacques',lines:[{account:'530',debit:8000,credit:0},{account:'411',debit:0,credit:8000}]};
 const {p}=await boot(b,{settings:S,primary:true,cats:{invoices:[f],entries:[pay]}});await open(p);
 ok('F : régénération proposée (un encaissement n\'est pas une vente)',(await g(p,'repair-missing-entries').count())===1);await p.close();}
await b.close();console.log(fails?('ÉCHECS '+fails):'TOUT PASSE');process.exit(fails?1:0)})();
