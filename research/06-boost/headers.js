/* CINDER header designs for every engine layout. Research only, used by the boost and parts benches.
   na: tiers 1-5 follow the catalog headers. turbo: tiers 1-4.
   pulse: how cleanly exhaust pulses reach the turbo (1 = inline six). flow: how much a header helps (1 = inline six).
   Collector layouts are standard practice. pulse and flow are trial values. */
const HeaderLab=(()=>{
'use strict';
const L={
 'I3':{primaries:3,pulse:1.05,flow:.95,why:'Pulses 240° apart never overlap, so one 3-into-1 collector is ideal.',
  na:['Cast 3-1 Header','Short 3-1 Header','Long 3-1 Header','Stepped 3-1 Header','Merge-Collector 3-1 Race Header'],
  turbo:['High-Flow Cast 3-1 Manifold','Tubular 3-1 Manifold','Equal-Length 3-1 Manifold','Forward-Mount 3-1 Race Manifold']},
 'I4':{primaries:4,pulse:.95,flow:1.05,why:'4-2-1 fills in the midrange and 4-1 favours high revs. Turbo versions pair cylinders 1+4 and 2+3 for a twin-scroll housing.',
  na:['Cast 4-1 Header','Street 4-2-1 Header','Long 4-2-1 Header','Stepped 4-1 Race Header','Merge-Collector 4-1 Race Header'],
  turbo:['High-Flow Cast Log Manifold','Tubular Equal-Length Manifold','Twin-Scroll 1+4 / 2+3 Manifold','Forward-Mount Twin-Scroll Race Manifold']},
 'I5':{primaries:5,pulse:.9,flow:.95,why:'Five pulses 144° apart overlap a little and cannot be split evenly, so 5-into-1 is the usual race layout.',
  na:['Cast 5-1 Header','Short 5-1 Header','Long 5-1 Header','Stepped 5-1 Header','Merge-Collector 5-1 Race Header'],
  turbo:['High-Flow Cast 5-1 Manifold','Tubular 5-1 Manifold','Equal-Length 5-1 Manifold','Big-Frame 5-1 Race Manifold']},
 'I6':{primaries:6,pulse:1,flow:1,why:'Splits into two clean groups of three (1-2-3 and 4-5-6), which suits twin-scroll and top-mount singles.',
  na:['Cast 3-1 Pair','Street 6-2-1 Header','Long 6-2-1 Header','Stepped 6-2 Race Header','Merge-Collector 6-1 Race Header'],
  turbo:['High-Flow Cast Manifold','Tubular Top-Mount Manifold','Twin-Scroll Top-Mount Manifold','Forward-Mount Race Manifold']},
 'V6':{primaries:3,pulse:1,flow:1,why:'Each bank is a clean group of three. One turbo per bank, or a crossover to a single.',
  na:['Shorty 3-1 Pair','Mid-Length 3-1 Pair','Long-Tube 3-1 Pair','Stepped 3-1 Pair','Merge-Collector 3-1 Race Pair'],
  turbo:['High-Flow Cast Bank Manifolds','Tubular 3-1 Bank Manifolds','Equal-Length Bank Manifolds','Forward-Facing Race Manifolds']},
 'V8':{primaries:4,pulse:.85,flow:1.15,why:'A cross-plane crank fires unevenly within each bank. Long tubes help a lot, and Tri-Y pairs the uneven pulses.',
  na:['Shorty Headers','Mid-Length Tri-Y Headers','Long-Tube 4-1 Headers','Stepped Race Headers','Zoomie Headers'],
  turbo:['Flipped Cast Manifolds','Tubular Turbo Headers','Forward-Facing 4-1 Headers','Big-Tube Forward-Facing Race Headers']},
 'V8 flat-plane':{primaries:4,pulse:.95,flow:1.1,why:'Even firing in each bank, so a plain 4-1 per side works like two race fours.',
  na:['Shorty 4-1 Pair','Mid-Length 4-1 Pair','Long 4-1 Pair','Stepped 4-1 Pair','Merge-Collector 4-1 Race Pair'],
  turbo:['High-Flow Cast Bank Manifolds','Tubular 4-1 Bank Manifolds','Equal-Length 4-1 Bank Manifolds','Race 4-1 Bank Manifolds']},
 'V10':{primaries:5,pulse:.9,flow:1.05,why:'Five cylinders per bank, so 5-into-1 on each side.',
  na:['Shorty 5-1 Pair','Mid-Length 5-1 Pair','Long-Tube 5-1 Pair','Stepped 5-1 Pair','Merge-Collector 5-1 Race Pair'],
  turbo:['High-Flow Cast Bank Manifolds','Tubular 5-1 Bank Manifolds','Equal-Length 5-1 Bank Manifolds','Big-Tube 5-1 Race Manifolds']},
 'V12':{primaries:6,pulse:1,flow:1.05,why:'Each bank behaves like an inline six: 6-2-1 for the street, 6-1 for high revs.',
  na:['Cast Bank Pair','Street 6-2-1 Pair','Long 6-2-1 Pair','Stepped 6-2-1 Pair','Merge-Collector 6-1 Race Pair'],
  turbo:['High-Flow Cast Bank Manifolds','Tubular 6-2 Bank Manifolds','Twin-Scroll Bank Manifolds','Race 6-2 Bank Manifolds']},
 'W16':{primaries:4,pulse:.85,flow:.9,why:'Four short banks and very little room, so each group of four gets its own compact collector.',
  na:['Cast Quad Manifolds','Short 4-1 Quad Set','Mid-Length 4-1 Quad Set','Stepped 4-1 Quad Set','Merge-Collector Quad Race Set'],
  turbo:['High-Flow Cast Quad Manifolds','Tubular 4-1 Quad Manifolds','Equal-Length Quad Manifolds','Race Quad Manifolds']},
 'Flat-4':{primaries:4,pulse:.9,flow:1.05,why:'The factory pipes are unequal, which makes the rumble. Equal-length pipes smooth it out and feed the turbo better.',
  na:['Unequal-Length Header','Equal-Length 4-2-1 Header','Long 4-2-1 Header','Stepped 4-1 Header','Merge-Collector 4-1 Race Header'],
  turbo:['Unequal-Length Header and Up-Pipe','Equal-Length Header and Up-Pipe','Twin-Scroll Equal-Length Header','Rotated-Mount Race Header']},
 'Flat-6':{primaries:3,pulse:1,flow:1.05,why:'Two clean groups of three on opposite sides, so 3-into-1 per bank.',
  na:['Cast 3-1 Pair','Street 3-1 Pair','Long 3-1 Pair','Stepped 3-1 Pair','Merge-Collector 3-1 Race Pair'],
  turbo:['High-Flow Cast 3-1 Pair','Tubular 3-1 Pair','Equal-Length 3-1 Pair','Center-Outlet Race Pair']},
 'Rotary 2-rotor':{primaries:2,pulse:1.1,flow:1.2,why:'Two very strong, very hot pulses. Rotaries respond more to the exhaust than piston engines, so primaries are long and thick-walled.',
  na:['Cast 2-1 Header','Short 2-1 Header','Long-Primary 2-1 Header','True-Dual Long Primaries','Peripheral-Port Race Header'],
  turbo:['High-Flow Cast Manifold','Thick-Wall Tubular Manifold','Twin-Scroll Tubular Manifold','Top-Mount Race Manifold']},
 'Rotary 4-rotor':{primaries:4,pulse:1.05,flow:1.2,why:'Four strong pulses, joined 4-into-1 for high revs or paired for a twin-scroll turbo.',
  na:['Cast 4-1 Header','Short 4-1 Header','Long 4-2-1 Header','Stepped 4-1 Header','Peripheral-Port 4-1 Race Header'],
  turbo:['High-Flow Cast Manifold','Thick-Wall Tubular 4-1 Manifold','Twin-Scroll 4-2 Manifold','Top-Mount Race Manifold']}
};
const LAYOUTS=Object.keys(L),FLAT_PLANE=/Voodoo|F136|F120|M840|TV8-52FP/;
// Catalog layout name plus engine code to a header layout. Null for electric.
const layoutOf=(layout,code='')=>layout==='Electric'?null:layout.startsWith('Rotary')?(/4/.test(layout)?'Rotary 4-rotor':'Rotary 2-rotor'):layout==='V8'&&FLAT_PLANE.test(code)?'V8 flat-plane':L[layout]?layout:(()=>{throw RangeError('No header design for '+layout)})();
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'_');
const DESIGNS=LAYOUTS.flatMap(k=>['na','turbo'].flatMap(kind=>L[k][kind].map((name,i)=>({id:`${kind==='na'?'header':'turbo_header'}_${slug(k)}_t${i+1}`,layout:k,kind,tier:i+1,name}))));
const design=(layout,kind,tier)=>DESIGNS.find(d=>d.layout===layout&&d.kind===kind&&d.tier===tier)||null;
return {LAYOUTS,SPEC:L,DESIGNS,layoutOf,design};
})();
if(typeof module!=='undefined')module.exports=HeaderLab;
