// Page script in a simulated DOM. Needs jsdom. Does not check layout. node smoke.cjs [part] [of]
const {JSDOM,VirtualConsole}=require('jsdom'),fs=require('fs'),assert=require('node:assert/strict');
const [part,of]=[+process.argv[2]||0,+process.argv[3]||1];
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const {window:w}=new JSDOM(fs.readFileSync(__dirname+'/CINDER-parts-impact.html','utf8'),{runScripts:'dangerously',virtualConsole:vc});
const d=w.document,$=id=>d.getElementById(id),set=(id,v)=>{$(id).value=v;$(id).dispatchEvent(new w.Event('change'))},main=()=>d.querySelector('main').textContent;
const usable=()=>parseFloat($('stats').querySelectorAll('b')[1].textContent),clean=()=>assert(!/NaN|undefined|Infinity/.test(main()),main().match(/.{40}(NaN|undefined|Infinity).{20}/)?.[0]);
assert.deepEqual(errors,[]);let slow=0;
const list=['turbo','centrifugal','screw','roots','nitrous','na'].flatMap(k=>[['chevrolet_camaro_ss_6th_gen_2016','',k],['mazda_rx_7_fd3s_1993','',k],['toyota_sprinter_trueno_corolla_levin_ae86_1983','eng_kaze_i6_3_0l_tt',k]]);
list.filter((_,i)=>i%of===part).forEach(([car,eng,kind])=>{
 $('car').value=car;$('engine').value=eng;set('kind',kind);clean();let n=0;
 if(!$('held').textContent.startsWith('No kit')){let last=usable();while($('fit')&&n++<14){const t=performance.now();$('fit').click();slow=Math.max(slow,performance.now()-t);clean();assert(usable()>=last-6,kind+last+' '+usable());last=usable()}if($('cool'))$('cool').click();clean();assert(n<14);const jobs=()=>[...d.querySelectorAll('[data-job]')];assert($('combos').textContent.length>50);for(let i=0;i<8&&jobs().length;i++){const t=performance.now();jobs()[0].click();slow=Math.max(slow,performance.now()-t);clean()}assert.match($('combos').textContent,/complete|No catalog part/,kind+$('combos').textContent)}
 console.log(car.slice(0,16),eng.slice(-7),kind,n,'steps',$('stats').querySelector('b')?.textContent||'no kit');
});
$('engine').value='';$('car').value='toyota_supra_turbo_a80_1993';set('kind','turbo');for(let i=0;i<2;i++)$('fit').click();
set('mode','override');assert.match($('wear').textContent,/points per race/);set('boost','999');assert.equal($('boost').value,'60');clean();
for(const s of d.querySelectorAll('#parts select')){s.value=s.options[s.options.length-1].value;s.dispatchEvent(new w.Event('change'));clean()}
$('reset').click();clean();assert.deepEqual(errors,[]);console.log('PASS page script, slowest tap',slow.toFixed(0),'ms');
