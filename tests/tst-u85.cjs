// v440 : cases à cocher de même taille et alignées (Réinitialiser), sur téléphone et ordinateur.
const {chromium}=require('playwright');const {boot}=require('./tst-harness.cjs');
let fails=0;const ok=(n,c,i)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' '+JSON.stringify(i)));if(!c)fails++};
// Mise en ligne minimale (identique à Tailwind) : la construction locale des tests n'a pas la feuille générée.
const CSS='.flex{display:flex}.items-start{align-items:flex-start}.gap-2{gap:.5rem}.grid{display:grid}.grid-cols-1{grid-template-columns:repeat(1,minmax(0,1fr))}*{box-sizing:border-box}';
(async()=>{const b=await chromium.launch(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{});
for(const w of [360,1100]){
 const ctx=await b.newContext({viewport:{width:1100,height:900}});
 const {p,errs}=await boot(b,{ctx,settings:{companyName:'T',currency:'HTG'},primary:true});
 await p.addStyleTag({content:CSS});if(process.env.TW)await p.addStyleTag({path:process.env.TW});
 await p.getByText('Administration',{exact:false}).first().click();await p.waitForTimeout(900);
 await p.getByRole('button',{name:/^Données/}).first().click();await p.waitForTimeout(600);
 await p.getByText('Réinitialiser…').last().click();await p.waitForTimeout(400);
 await p.setViewportSize({width:w,height:900});await p.waitForTimeout(600);
 const panneau=p.locator('div.rounded-lg',{hasText:'Tout cocher (complète)'}).last();
 const boites=await panneau.locator('input[type=checkbox]').evaluateAll(l=>l.map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.width),Math.round(r.height),Math.round(r.left)]}));
 ok(w+' px : au moins 9 cases',boites.length>=9,boites.length);
 ok(w+' px : toutes les cases en 18 × 18',boites.every(x=>x[0]===18&&x[1]===18),boites);
 if(w<700)ok(w+' px : cases alignées à gauche',new Set(boites.slice(0,9).map(x=>x[2])).size===1,boites.map(x=>x[2]));
 await panneau.screenshot({path:'/tmp/u85-'+w+'.png'});
 ok(w+' px : aucune erreur',errs.length===0,errs.slice(0,2));await ctx.close();
}
console.log(fails?fails+' ÉCHEC(S)':'TOUT PASSE');await b.close();process.exit(fails?1:0)})();
