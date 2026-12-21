const E=require('./model.js'),assert=require('node:assert/strict');
const almost=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' vs '+y);
let count=0;
for(const p of E.presets)for(const cam of Object.keys(E.profiles)){
 const c={...p,cam},g=E.build(c).g,a=g.cam,m=E.build({...c,advance:7}).g.cam;
 almost(a.ivo+180+a.ivc,a.intake.duration);
 almost(a.evo+180+a.evc,a.exhaust.duration);
 almost(a.separation,(a.intake.center-a.exhaust.center)/2);
 almost(m.overlap,a.overlap);almost(m.overlapArea,a.overlapArea);
 for(const k of ['intake','exhaust']){
  const l=a[k];almost(E.lobeLift(l,l.open),0);almost(E.lobeLift(l,l.shut),0);
  almost(E.lobeLift(l,l.center),l.lift);almost(E.lobeLift(l,l.center+l.check/2),1.27);
  almost(m[k].center,l.center-7);almost(m[k].mean,l.mean);
  assert(l.mean>0&&l.mean<l.areaAt(l.center));
 }
 assert(a.ivc>10&&a.ivc<125&&g.geometricDCR<c.cr);
 assert(E.build({...c,head:80}).g.valve<g.valve);
 assert(E.build(c).c.red===c.red);
 count++;
}
const card=cam=>E.build({id:'lt1',cam}).g.cam;
assert(card('boost').overlapArea<card('sport').overlapArea);
const flow=pe=>E.breathe(E.build({id:'lt1',cam:'race'}),3000,.15,110000,300,pe,950,.16,1);
assert(flow(170000).residual>flow(100000).residual&&flow(170000).next<flow(100000).next);
console.log('PASS',count,'cam and head pairings, angles, lift check, phase, reversion, RPM independence');
