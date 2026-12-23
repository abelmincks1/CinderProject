/* CINDER Branch 09: craftsmanship prefixes, machine shop reforge and blueprint grade-up.
   Rarity only unlocks a prefix band. Every number a prefix changes is listed on item.modifier.deltas.
   Mythic rolls from the best prefixes of the Legendary band, so it has the same mechanical ceiling.

   modifier  { id, label, band, group, deltas, upRolled, upRollSteps }. Plain JSON, safe to store in a save.
   Up-roll   a sleeper: a Common, Uncommon or Rare item whose prefix comes from a higher band. The chances are UPROLL_ODDS. No item
             below Legendary can reach the Legendary band, so an up-roll never beats a Legendary.
   Body      hoods, trunks, doors and other panels have no rarity and no prefixes. See isDropEligible.
   deltas    percent of the part's own rating. Lower is better for heat, weight and shift time. Three have their own base:
             revDeltaRpm is rpm, spoolPct is percent of spool onset rpm, shiftMsPct is percent of the part's share of a shift.
   Pools     a prefix is offered only if its first delta moves a stat the part has. Deltas the part cannot use are left out,
             so nothing is shown that applyPartModifier would ignore. Rare trade-offs need every delta to apply.
   Every prefix in a pool is equally likely. The caller supplies the random draws, each in [0, 1]. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CinderModifiers = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
'use strict';

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
const clone = value => JSON.parse(JSON.stringify(value));
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
function fail(code, message) {
  const error = new RangeError(message);
  error.code = code;
  throw error;
}

// ---- Published tables ----

// Grouped by subcategory because some pages replace a part's category with a shop category.
// weight_reduction covers unrelated hardware, so its parts are grouped by slot instead.
const GROUPS = freeze({
  induction: { label: 'Induction', subcategories: ['air_filter', 'air_intake', 'throttle_body', 'intake_manifold', 'single_turbo',
    'multi_turbo', 'supercharger_kit', 'wastegate', 'boost_controller', 'blow_off_valve', 'blower_pulley', 'crank_pulley', 'drive_ratio_gears'] },
  exhaust: { label: 'Exhaust', subcategories: ['header', 'turbo_manifold', 'downpipe', 'exhaust_system', 'muffler'] },
  engine: { label: 'Engine', subcategories: ['camshaft', 'cylinder_head', 'pistons', 'connecting_rods', 'crankshaft', 'block_upgrade',
    'apex_seals', 'rotary_port_apex', 'rotary_housing', 'rotary_shaft'] }, // Swap engines also belong here.
  fuel_cooling: { label: 'Fuel & Cooling', subcategories: ['fuel_pump', 'injectors', 'fuel_type_kit', 'methanol_system', 'radiator',
    'intercooler', 'nitrous_system', 'nitrous_support'] },
  electronics: { label: 'Electronics', subcategories: ['ecu', 'ignition', 'nitrous_controller'] },
  drivetrain: { label: 'Drivetrain', subcategories: ['clutch', 'flywheel', 'transmission', 'final_drive', 'differential', 'axles_driveshaft'] },
  suspension: { label: 'Suspension', subcategories: ['suspension'], slots: ['rear_link', 'wheelie_bars'] },
  cage_chassis: { label: 'Cage & Chassis', subcategories: [], slots: ['connectors', 'cage', 'back_half', 'battery'] },
  wheels_tires: { label: 'Wheels & Tires', subcategories: ['tire', 'wheel'] }
});
const SLOTTED = 'weight_reduction';
// Body panels stay in the cash shop. They never drop, cannot be crafted and never carry a prefix.
const EXCLUDED_BODY_SLOTS = freeze(['hood', 'trunk', 'doors', 'bumpers', 'windows', 'interior', 'scoop']);
const groupBySubcategory = Object.fromEntries(Object.entries(GROUPS).flatMap(([id, g]) => g.subcategories.map(s => [s, id])));
const groupBySlot = Object.fromEntries([...Object.entries(GROUPS).flatMap(([id, g]) => (g.slots || []).map(s => [s, id])),
  ...EXCLUDED_BODY_SLOTS.map(s => [s, 'body_aero'])]);

const BANDS = freeze(['common', 'uncommon', 'rare', 'epic', 'legendary']);
// Chance of each prefix band by item rarity. Rare stops at Epic and Epic never up-rolls, so only Legendary and Mythic items
// can hold a Legendary prefix. Mythic also stays inside the better half of that band.
const UPROLL_ODDS = freeze({
  common: { common: 0.950, uncommon: 0.042, rare: 0.008 },
  uncommon: { uncommon: 0.950, rare: 0.044, epic: 0.006 },
  rare: { rare: 0.965, epic: 0.035 },
  epic: { epic: 1.000 },
  legendary: { legendary: 1.000 },
  mythic: { legendary: 1.000 }
});

const DELTA_BOUNDS = freeze({
  flowPct: [-3, 5.5], spoolPct: [-3, 6], boostCapPct: [-2.5, 5], fuelFlowPct: [-3, 5.5], coolingPct: [-3, 6],
  heatPct: [-18, 4], weightPct: [-12, 6], shiftMsPct: [-8, 4], // Lower is better for these three.
  gripPct: [-2, 4], stiffnessPct: [-4, 6], nitrousPct: [-2.5, 5], revDeltaRpm: [-100, 250]
});
// [label, score weight]. The weights rank rolls of the same part against each other. They are not a power estimate.
const DELTA_INFO = {
  flowPct: ['flow', 1], spoolPct: ['spool', .8], boostCapPct: ['boost cap', .6], fuelFlowPct: ['fuel flow', .8], coolingPct: ['cooling', .6],
  heatPct: ['heat', .4], weightPct: ['weight', .4], shiftMsPct: ['shift time', .6], gripPct: ['grip', 1], stiffnessPct: ['stiffness', .5],
  nitrousPct: ['nitrous', .8], revDeltaRpm: ['rpm redline', .7]
};
const LOWER_IS_BETTER = ['heatPct', 'weightPct', 'shiftMsPct'];
const isGood = (key, value) => LOWER_IS_BETTER.includes(key) ? value < 0 : value > 0;

// The first delta of each prefix decides which parts can roll it.
const TABLE = {
  induction: {
    common: {
      'Rough-Cast': { flowPct: -3, weightPct: 5 }, 'Mis-Ported': { flowPct: -1.5, heatPct: 3 }, 'Heavy-Wall': { weightPct: 6 },
      'Sloppy-Fit': { boostCapPct: -2.5, spoolPct: -2 }, 'Stock-Spec': {}, 'Deburred': { flowPct: 1 }, 'Dressed': { weightPct: -1 }
    },
    uncommon: {
      'Clean-Cast': { flowPct: 2 }, 'Street-Spec': { flowPct: 1.5, spoolPct: 1 }, 'Lightened': { weightPct: -2.5 },
      'Trued': { boostCapPct: 2, weightPct: -1 }, 'Quick-Vent': { shiftMsPct: -2.5 }
    },
    rare: {
      'Quick-Spool': { spoolPct: 5, flowPct: -2 }, 'Port-Matched': { flowPct: 4, spoolPct: -2 }, 'Big-Bore': { flowPct: 4, weightPct: 3 },
      'High-Flow': { flowPct: 3 }, 'Smooth-Bore': { flowPct: 2.5 }, 'High-Boost': { boostCapPct: 4, heatPct: 3 },
      'Stiff-Spring': { boostCapPct: 3.5, weightPct: 2 }, 'Featherweight': { weightPct: -10 }, 'Thermal-Wrap': { heatPct: -12 },
      'Snap-Shift': { shiftMsPct: -6, weightPct: 1 }
    },
    epic: {
      'CNC-Ported': { flowPct: 4.5 }, 'Ceramic-Coated': { flowPct: 3.5, heatPct: -14 }, 'Cryo-Treated': { boostCapPct: 4.5, weightPct: -3 },
      'Dynamic-Balanced': { spoolPct: 4.5, flowPct: 3 }, 'Billet-Milled': { weightPct: -11, flowPct: 3 }, 'Track-Prepped': { shiftMsPct: -7, weightPct: -4 }
    },
    legendary: {
      'Blueprinted': { flowPct: 5.5, spoolPct: 4, boostCapPct: 3, weightPct: -6 }, 'Works-Spec': { flowPct: 5, boostCapPct: 4, heatPct: -12, spoolPct: 3 },
      'Hand-Built': { boostCapPct: 5, flowPct: 5, weightPct: -8 }, 'Dyno-Matched': { spoolPct: 6, flowPct: 4.5, boostCapPct: 3 },
      'Pro-Stock': { weightPct: -12, flowPct: 4.5, boostCapPct: 3.5 }, 'Team-Issue': { shiftMsPct: -8, weightPct: -10 }
    }
  },
  exhaust: {
    common: {
      'Rough-Cast': { flowPct: -3, weightPct: 4 }, 'Leaky-Joint': { flowPct: -1.5 }, 'Heavy-Wall': { weightPct: 6 },
      'Sloppy-Fit': { spoolPct: -3, heatPct: 3 }, 'Stock-Spec': {}, 'Deburred': { flowPct: 1 }, 'Dressed': { weightPct: -1 }
    },
    uncommon: {
      'Clean-Cast': { flowPct: 2 }, 'Street-Spec': { flowPct: 1.5, spoolPct: 1 }, 'Lightened': { weightPct: -2.5 }, 'Trued': { spoolPct: 2, heatPct: -2 }
    },
    rare: {
      'Quick-Spool': { spoolPct: 5, flowPct: -2 }, 'Port-Matched': { flowPct: 4, spoolPct: -2 }, 'Big-Tube': { flowPct: 4, weightPct: 3 },
      'Featherweight': { weightPct: -10 }, 'Thermal-Wrap': { heatPct: -12 }
    },
    epic: {
      'CNC-Ported': { flowPct: 4.5 }, 'Ceramic-Coated': { heatPct: -15, spoolPct: 3 }, 'Pulse-Tuned': { spoolPct: 4.5, heatPct: -5 },
      'Thin-Wall': { weightPct: -11 }, 'Track-Prepped': { flowPct: 4, weightPct: -4 }
    },
    legendary: {
      'Blueprinted': { flowPct: 5.5, spoolPct: 3, weightPct: -5 }, 'Works-Spec': { flowPct: 5, weightPct: -8, spoolPct: 4 },
      'Hand-Built': { weightPct: -12, flowPct: 4, heatPct: -16 }, 'Dyno-Matched': { spoolPct: 6, heatPct: -12, flowPct: 4 },
      'Pro-Stock': { flowPct: 4.5, weightPct: -10 }
    }
  },
  engine: {
    common: {
      'Rough-Cast': { flowPct: -3, weightPct: 4 }, 'Heavy-Wall': { weightPct: 6 }, 'Sloppy-Fit': { revDeltaRpm: -100 },
      'Off-Balance': { revDeltaRpm: -50, flowPct: -1.5 }, 'Stock-Spec': {}, 'Deburred': { revDeltaRpm: 25, flowPct: 1 }
    },
    uncommon: {
      'Clean-Cast': { flowPct: 2 }, 'Street-Spec': { revDeltaRpm: 50, flowPct: 1 }, 'Lightened': { weightPct: -2.5 }, 'Trued': { revDeltaRpm: 75 }
    },
    rare: {
      'High-Wind': { revDeltaRpm: 175, flowPct: -1.5 }, 'Torque-Cut': { flowPct: 4, revDeltaRpm: -50 }, 'Thick-Deck': { flowPct: 4, weightPct: 3 },
      'Featherweight': { weightPct: -10 }, 'Stress-Relieved': { revDeltaRpm: 100 }, 'Micro-Polished': { revDeltaRpm: 125 }
    },
    epic: {
      'CNC-Ported': { flowPct: 4.5 }, 'Cryo-Treated': { revDeltaRpm: 175 }, 'Dynamic-Balanced': { revDeltaRpm: 200, weightPct: -3 },
      'Billet-Milled': { weightPct: -11, revDeltaRpm: 150 }, 'Track-Prepped': { flowPct: 3.5, revDeltaRpm: 100 }
    },
    legendary: {
      'Blueprinted': { revDeltaRpm: 225, flowPct: 5, weightPct: -5 }, 'Works-Spec': { flowPct: 5.5, revDeltaRpm: 150 },
      'Hand-Built': { revDeltaRpm: 250, flowPct: 4, weightPct: -8 }, 'Dyno-Matched': { flowPct: 5, revDeltaRpm: 200, weightPct: -4 },
      'Pro-Stock': { weightPct: -12, flowPct: 4, revDeltaRpm: 200 }
    }
  },
  fuel_cooling: {
    common: {
      'Rough-Cast': { fuelFlowPct: -3, weightPct: 4 }, 'Mismatched': { fuelFlowPct: -1.5 }, 'Clogged-Core': { coolingPct: -3, weightPct: 3 },
      'Heavy-Wall': { weightPct: 6 }, 'Sloppy-Fit': { nitrousPct: -2.5 }, 'Stock-Spec': {}, 'Deburred': { fuelFlowPct: 1 },
      'Flushed': { coolingPct: 1 }, 'Dressed': { weightPct: -1 }
    },
    uncommon: {
      'Clean-Cast': { coolingPct: 2 }, 'Street-Spec': { fuelFlowPct: 1.5 }, 'Flow-Checked': { fuelFlowPct: 2.5 }, 'Lightened': { weightPct: -2.5 },
      'Trimmed': { weightPct: -1.5 }, 'Trued': { nitrousPct: 2 }
    },
    rare: {
      'High-Volume': { fuelFlowPct: 4, weightPct: 4 }, 'Flow-Matched': { fuelFlowPct: 3.5 }, 'Fine-Mist': { fuelFlowPct: 3 },
      'Dense-Core': { coolingPct: 4.5, weightPct: 4 }, 'Open-Fin': { flowPct: 4, coolingPct: -2 }, 'Hot-Shot': { nitrousPct: 4, weightPct: 3 },
      'Featherweight': { weightPct: -10 }, 'Skeletonized': { weightPct: -8 }
    },
    epic: {
      'CNC-Ported': { fuelFlowPct: 4.5 }, 'Dynamic-Balanced': { fuelFlowPct: 4, weightPct: -4 }, 'Cryo-Treated': { coolingPct: 4.5 },
      'High-Density': { flowPct: 4, coolingPct: 3 }, 'Track-Prepped': { nitrousPct: 4, weightPct: -3 }, 'Billet-Milled': { weightPct: -11, coolingPct: 3 },
      'Thin-Wall': { weightPct: -10.5, nitrousPct: 3 }
    },
    legendary: {
      'Blueprinted': { fuelFlowPct: 5.5, weightPct: -6 }, 'Dyno-Matched': { fuelFlowPct: 5, weightPct: -8 }, 'Works-Spec': { coolingPct: 6, flowPct: 5, weightPct: -6 },
      'Pro-Stock': { nitrousPct: 5, weightPct: -8 }, 'Hand-Built': { weightPct: -12, coolingPct: 5, fuelFlowPct: 4.5, nitrousPct: 4 },
      'Team-Issue': { weightPct: -11.5, coolingPct: 5.5, flowPct: 5, nitrousPct: 4.5 }
    }
  },
  electronics: {
    common: {
      'Cold-Solder': { revDeltaRpm: -100, flowPct: -2 }, 'Noisy-Signal': { revDeltaRpm: -50 }, 'Heavy-Wall': { weightPct: 6 },
      'Sloppy-Fit': { nitrousPct: -2.5 }, 'Stock-Spec': {}, 'Deburred': { revDeltaRpm: 25, flowPct: 1 }, 'Dressed': { weightPct: -1 }
    },
    uncommon: {
      'Clean-Signal': { flowPct: 2 }, 'Street-Spec': { revDeltaRpm: 50, flowPct: 1 }, 'Trued': { revDeltaRpm: 75 }, 'Lightened': { weightPct: -2.5 },
      'Smooth-Ramp': { nitrousPct: 2, gripPct: 1 }
    },
    rare: {
      'Hot-Map': { flowPct: 4, revDeltaRpm: -50 }, 'High-Wind': { revDeltaRpm: 175, flowPct: -1.5 }, 'Low-Noise': { revDeltaRpm: 100 },
      'Fast-Clock': { revDeltaRpm: 125 }, 'Featherweight': { weightPct: -10 }, 'Hard-Hit': { nitrousPct: 4, weightPct: 3 },
      'Soft-Bite': { gripPct: 2.5, weightPct: 2 }
    },
    epic: {
      'Dyno-Flashed': { flowPct: 4.5 }, 'Cryo-Treated': { revDeltaRpm: 175 }, 'Track-Prepped': { revDeltaRpm: 200, flowPct: 3 },
      'Billet-Milled': { weightPct: -11, nitrousPct: 3 }, 'Race-Mapped': { nitrousPct: 4.5, gripPct: 3 }
    },
    legendary: {
      'Blueprinted': { revDeltaRpm: 225, flowPct: 5, gripPct: 3 }, 'Works-Spec': { flowPct: 5.5, revDeltaRpm: 150 },
      'Hand-Built': { revDeltaRpm: 250, flowPct: 4 }, 'Dyno-Matched': { flowPct: 5, revDeltaRpm: 200 },
      'Pro-Stock': { nitrousPct: 5, gripPct: 4, weightPct: -6 }, 'Team-Issue': { nitrousPct: 4.5, gripPct: 3.5, weightPct: -10 }
    }
  },
  drivetrain: {
    common: {
      'Rough-Cast': { shiftMsPct: 4, weightPct: 4 }, 'Heavy-Wall': { weightPct: 6 }, 'Sloppy-Fit': { shiftMsPct: 3 }, 'Glazed': { gripPct: -2 },
      'Stock-Spec': {}, 'Deburred': { shiftMsPct: -1 }
    },
    uncommon: {
      'Clean-Cast': { weightPct: -1.5 }, 'Street-Spec': { shiftMsPct: -2, gripPct: 1 }, 'Lightened': { weightPct: -2.5 }, 'Trued': { shiftMsPct: -2.5 }
    },
    rare: {
      'Snap-Shift': { shiftMsPct: -6, weightPct: 1 }, 'Close-Lash': { shiftMsPct: -5 }, 'Micro-Polished': { shiftMsPct: -4.5 },
      'Soft-Bite': { gripPct: 2.5, weightPct: 2 }, 'Featherweight': { weightPct: -10 }
    },
    epic: {
      'Cryo-Treated': { shiftMsPct: -6.5 }, 'Dynamic-Balanced': { shiftMsPct: -7, weightPct: -3 }, 'Billet-Milled': { weightPct: -11, shiftMsPct: -4 },
      'Track-Prepped': { gripPct: 3.5, shiftMsPct: -4 }
    },
    legendary: {
      'Blueprinted': { shiftMsPct: -8, weightPct: -6, gripPct: 3 }, 'Works-Spec': { shiftMsPct: -7.5, weightPct: -8, gripPct: 3.5 },
      'Hand-Built': { weightPct: -12, shiftMsPct: -7 }, 'Pro-Stock': { gripPct: 4, shiftMsPct: -7, weightPct: -8 }
    }
  },
  // Suspension parts work through spring, damper and link stiffness. Tire grip belongs to wheels_tires alone.
  suspension: {
    common: {
      'Rough-Cast': { stiffnessPct: -4, weightPct: 4 }, 'Heavy-Wall': { weightPct: 6 }, 'Sloppy-Fit': { stiffnessPct: -2.5 }, 'Stock-Spec': {},
      'Aligned': { stiffnessPct: 1 }, 'Deburred': { weightPct: -1 }
    },
    uncommon: {
      'Street-Spec': { stiffnessPct: 1.5 }, 'Trued': { stiffnessPct: 2, weightPct: -1 }, 'Lightened': { weightPct: -2.5 }, 'Clean-Cast': { weightPct: -1.5, stiffnessPct: 1 }
    },
    rare: {
      'Stiff-Valved': { stiffnessPct: 5, weightPct: 3 }, 'Corner-Balanced': { stiffnessPct: 3 }, 'Fine-Tuned': { stiffnessPct: 2.5 },
      'Featherweight': { weightPct: -10 }, 'Skeletonized': { weightPct: -8 }
    },
    epic: {
      'Track-Prepped': { stiffnessPct: 3.5 }, 'Cryo-Treated': { stiffnessPct: 4.5, weightPct: -4 }, 'Billet-Milled': { weightPct: -11 },
      'Dynamic-Balanced': { weightPct: -10.5, stiffnessPct: 3 }
    },
    legendary: {
      'Blueprinted': { stiffnessPct: 5.5, weightPct: -6 }, 'Works-Spec': { stiffnessPct: 5, weightPct: -8 }, 'Hand-Built': { weightPct: -12, stiffnessPct: 5 },
      'Pro-Stock': { weightPct: -11.5, stiffnessPct: 5.5 }, 'Strip-Matched': { stiffnessPct: 6, weightPct: -10 }
    }
  },
  cage_chassis: {
    common: {
      'Rough-Cut': { stiffnessPct: -4, weightPct: 4 }, 'Heavy-Wall': { weightPct: 6 }, 'Off-Square': { stiffnessPct: -2 }, 'Stock-Spec': {},
      'Squared': { stiffnessPct: 1 }, 'Deburred': { weightPct: -1 }
    },
    uncommon: {
      'Street-Spec': { stiffnessPct: 1.5 }, 'Clean-Weld': { stiffnessPct: 2, weightPct: -1 }, 'Lightened': { weightPct: -2.5 }, 'Trimmed': { weightPct: -1.5, stiffnessPct: 1 }
    },
    rare: {
      'Gusseted': { stiffnessPct: 5, weightPct: 3 }, 'Stress-Relieved': { stiffnessPct: 3 }, 'Tight-Notched': { stiffnessPct: 2.5 },
      'Featherweight': { weightPct: -10 }, 'Skeletonized': { weightPct: -8 }
    },
    epic: {
      'Seam-Welded': { stiffnessPct: 4.5, weightPct: -5 }, 'Track-Prepped': { stiffnessPct: 3.5 }, 'Thin-Wall': { weightPct: -11 },
      'Heat-Treated': { weightPct: -10.5, stiffnessPct: 3 }
    },
    legendary: {
      'Blueprinted': { stiffnessPct: 5.5, weightPct: -6 }, 'Works-Spec': { stiffnessPct: 5, weightPct: -8 }, 'Hand-Built': { weightPct: -12, stiffnessPct: 5 },
      'Pro-Stock': { weightPct: -11.5, stiffnessPct: 5.5 }, 'Strip-Matched': { stiffnessPct: 6, weightPct: -10 }
    }
  },
  wheels_tires: {
    common: {
      'Rough-Cast': { gripPct: -2, weightPct: 4 }, 'Heavy-Wall': { weightPct: 6 }, 'Out-of-Round': { gripPct: -1.5, weightPct: 3 }, 'Stock-Spec': {},
      'Balanced': { gripPct: 1 }, 'Deburred': { weightPct: -1 }
    },
    uncommon: {
      'Street-Spec': { gripPct: 1.5 }, 'Trued': { gripPct: 2, weightPct: -1 }, 'Lightened': { weightPct: -2.5 }, 'Clean-Cast': { weightPct: -1.5 }
    },
    rare: {
      'Soft-Bite': { gripPct: 2.5, weightPct: 2 }, 'Sure-Foot': { gripPct: 2.5 }, 'Fine-Tuned': { gripPct: 2.25 },
      'Featherweight': { weightPct: -10 }, 'Skeletonized': { weightPct: -8 }
    },
    epic: {
      'Track-Prepped': { gripPct: 3.5 }, 'Cryo-Treated': { gripPct: 3, weightPct: -4 }, 'Billet-Milled': { weightPct: -11 }, 'Dynamic-Balanced': { weightPct: -10.5, gripPct: 3 }
    },
    legendary: {
      'Blueprinted': { gripPct: 4, weightPct: -6 }, 'Works-Spec': { gripPct: 3.75, weightPct: -8 }, 'Hand-Built': { weightPct: -12, gripPct: 3.5 },
      'Pro-Stock': { weightPct: -11.5, gripPct: 3.75 }, 'Strip-Matched': { weightPct: -10.5, gripPct: 4 }
    }
  }
};
function checkBounds(id, deltas) {
  for (const [key, value] of Object.entries(deltas)) {
    const [lo, hi] = own(DELTA_BOUNDS, key) ? DELTA_BOUNDS[key] : fail('BAD_DELTA', id + ' has unknown delta ' + key);
    if (!(value >= lo && value <= hi)) fail('BAD_DELTA', id + ' ' + key + ' is outside ' + lo + '..' + hi);
  }
}
const MODIFIERS = freeze(Object.fromEntries(Object.entries(TABLE).flatMap(([group, bands]) => BANDS.flatMap(band =>
  Object.entries(bands[band]).map(([label, deltas]) => {
    const id = [group, band, label.toLowerCase().replace(/-/g, '_')].join('_');
    checkBounds(id, deltas);
    return [id, { id, label, band, group, deltas }];
  })))));

const REFORGE_CONFIG = freeze({
  multipliers: { common: 0.08, uncommon: 0.10, rare: 0.14, epic: 0.18, legendary: 0.22, mythic: 0.22 },
  cashFloors: { common: 120, uncommon: 200, rare: 350, epic: 600, legendary: 1000, mythic: 1000 },
  cashStep: 10, defaultPrice: 500, creditFloor: 15, creditShare: 0.5
});
// Mythic and serialized items are never made by grading up.
const GRADE_UP_COSTS = freeze({
  common: { to: 'uncommon', cash: 500, credits: 60 },
  uncommon: { to: 'rare', cash: 1200, credits: 160 },
  rare: { to: 'epic', cash: 2800, credits: 400 },
  epic: { to: 'legendary', cash: 6000, credits: 900 },
  legendary: null, mythic: null
});

// ---- Which stats each delta moves ----

// A factory manual shift takes 250 ms (sim_lab gears()). Clutch, flywheel, final drive, differential and axles each own a fifth,
// so a full matched set changes the shift by the percentage shown.
const SHIFT_SHARE_MS = 50;
// Four decimals keep floating-point noise out of saves.
const tidy = value => Math.round(value * 1e4) / 1e4;
// Raises or lowers the size of a rating. A negative rating, such as -60 F of charge cooling, grows more negative.
function scale(value, pct) {
  if (Array.isArray(value)) return value.map(v => scale(v, pct));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scale(v, pct)]));
  return typeof value === 'number' ? tidy(value * (1 + pct / 100)) : value;
}
// Moves a signed value up or down. A part that saves 30 lb saves 33 lb when it is 10% lighter.
const shiftBy = (value, pct) => tidy(value + Math.abs(value) * pct / 100);
const usable = value => value != null && value !== 0;
// Applies change to each listed key the target has. Returns true if there was one.
function edit(target, keys, change) {
  let used = false;
  for (const key of keys) if (target && usable(target[key])) { target[key] = change(target[key]); used = true; }
  return used;
}

const TURBOS = ['single_turbo', 'multi_turbo'];
const isEngine = entry => entry.subcategory == null && entry.factory_hp != null;
/* Each function edits a private copy and returns true if the part has a stat for that delta.
   durability_hp_limit, block_limit_hp and reliability_pct are never touched. */
const PART_EFFECTS = {
  flowPct: (p, x) => edit(p.stats, ['hp_ceiling', 'rated_gain_hp', 'gain_hp', 'rated_hp', 'gate_flow_hp', 'airflow_rel', 'tq_pct', 'hp_pct'], v => scale(v, x)),
  // Faster spool means a lower onset rpm. spool_shift_pct and spool_pct are percent of onset, negative is earlier.
  spoolPct(p, x) {
    if (!TURBOS.includes(p.subcategory)) return edit(p.stats, ['spool_shift_pct', 'spool_pct'], v => tidy(v - x));
    p.stats.spool_shift_pct = tidy((p.stats.spool_shift_pct || 0) - x);
    edit(p, ['spool_rpm_ref_2L'], v => scale(v, -x));
    for (const band of p.engine_fit || []) edit(band, ['spool_rpm', 'full_boost_rpm'], v => scale(v, -x));
    return true;
  },
  // A pulley only scales its overdrive, the part above 1:1.
  boostCapPct: (p, x) => [edit(p.stats, ['boost_psi_max', 'boost_psi_adjust_range', 'boost_control', 'boost_support_psi'], v => scale(v, x)),
    edit(p.stats, ['drive_mult'], v => tidy(1 + (v - 1) * (1 + x / 100)))].some(Boolean),
  fuelFlowPct: (p, x) => edit(p.stats, ['flow_cc_min', 'flow_lb_hr', 'flow_lph', 'hp_rating'], v => scale(v, x)),
  coolingPct: (p, x) => edit(p.stats, ['cooling', 'charge_cooling', 'charge_cooling_eff', 'charge_temp_delta_f'], v => scale(v, x)),
  heatPct: (p, x) => [edit(p.stats, ['heat'], v => scale(v, x)), edit(p.stats, ['intake_temp_delta_f'], v => scale(v, -x))].some(Boolean),
  // rot_mass_lb is rotating weight removed, so a lighter part has more of it.
  weightPct: (p, x) => [edit(p, ['weight_lb'], v => shiftBy(v, x)), edit(p.stats, ['rot_mass_lb'], v => scale(v, -x))].some(Boolean),
  // A gearbox scales its own shift time. Other parts scale their share of a factory shift.
  shiftMsPct(p, x) {
    if (edit(p, ['shift_time_ms'], v => scale(v, x))) return true;
    if (groupBySubcategory[p.subcategory] !== 'drivetrain' && !usable(p.stats.shift_ms)) return false;
    p.stats.shift_ms = tidy((p.stats.shift_ms || 0) + SHIFT_SHARE_MS * x / 100);
    return true;
  },
  gripPct: (p, x) => edit(p.stats, ['grip_mult', 'launch_pct', 'weight_transfer'], v => scale(v, x)),
  // Springs, links and mounts put their stiffness to work as launch and weight transfer. Those are the catalog's ratings for it.
  stiffnessPct: (p, x) => edit(p.stats, p.subcategory === 'suspension' || p.subcategory === SLOTTED
    ? ['chassis_stiffness', 'launch_pct', 'weight_transfer'] : ['chassis_stiffness'], v => scale(v, x)),
  nitrousPct: (p, x) => [edit(p.stats, ['hp_add', 'ramp_start_pct', 'shot_consistency_pct'], v => scale(v, x)), edit(p, ['stage_hp'], v => scale(v, x))].some(Boolean),
  // The engine model adds redline_delta_rpm from every fitted part. An ECU sets the ceiling instead.
  revDeltaRpm(p, x) {
    if (edit(p.stats, ['max_rpm_unlock'], v => tidy(v + x))) return true;
    if (groupBySubcategory[p.subcategory] !== 'engine' && p.subcategory !== 'ignition') return false;
    p.stats.redline_delta_rpm = tidy((p.stats.redline_delta_rpm || 0) + x);
    return true;
  }
};
const ENGINE_EFFECTS = {
  flowPct: (e, x) => edit(e, ['factory_hp', 'factory_torque_lbft', 'hp_per_liter'], v => scale(v, x)),
  weightPct: (e, x) => edit(e, ['weight_lb'], v => shiftBy(v, x)),
  revDeltaRpm: (e, x) => e.layout !== 'Electric' && edit(e, ['redline_rpm'], v => tidy(v + x))
};
const copyOf = entry => {
  const copy = clone(entry);
  if (!isEngine(copy)) copy.stats = copy.stats || {};
  return copy;
};
const effectsOf = entry => isEngine(entry) ? ENGINE_EFFECTS : PART_EFFECTS;
function supportedDeltas(entry) {
  const effects = effectsOf(entry), probe = copyOf(entry);
  return Object.keys(effects).filter(key => effects[key](probe, 0));
}

// ---- Pools ----

function effectiveBand(rarity) {
  if (rarity === 'mythic') return 'legendary';
  return BANDS.includes(rarity) ? rarity : fail('UNKNOWN_RARITY', 'Unknown rarity ' + rarity);
}
function groupOf(entry, kind) {
  if (!entry || typeof entry !== 'object') fail('UNKNOWN_ITEM', 'groupOf needs a catalog entry');
  if (kind === 'engine' || kind === 'engines' || (kind == null && isEngine(entry))) return 'engine';
  if (entry.subcategory === SLOTTED) {
    return own(groupBySlot, entry.slot) ? groupBySlot[entry.slot] : fail('UNMAPPED_SLOT', 'Unmapped ' + SLOTTED + ' slot ' + entry.slot);
  }
  return own(groupBySubcategory, entry.subcategory) ? groupBySubcategory[entry.subcategory]
    : fail('UNMAPPED_SUBCATEGORY', 'Unmapped part subcategory ' + entry.subcategory);
}
// False only for body panels. Carbon intake parts change airflow, so they stay in.
const isDropEligible = (entry, kind) => kind === 'engine' || kind === 'engines'
  || !(entry.subcategory === SLOTTED && EXCLUDED_BODY_SLOTS.includes(entry.slot));
// Equally likely prefixes for this exact item, as fresh copies. Mythic keeps the better half of the Legendary pool. Body panels have none.
function modifiersFor(entry, kind, rarity) {
  const band = effectiveBand(rarity), group = groupOf(entry, kind), supported = supportedDeltas(entry), pool = [];
  for (const mod of Object.values(MODIFIERS)) {
    if (mod.group !== group || mod.band !== band) continue;
    const keys = Object.keys(mod.deltas), kept = keys.filter(k => supported.includes(k));
    if (keys.length && !kept.includes(keys[0]) || band === 'rare' && kept.length < keys.length) continue;
    pool.push({ ...mod, deltas: Object.fromEntries(kept.map(k => [k, mod.deltas[k]])) });
  }
  if (rarity !== 'mythic') return pool;
  return pool.sort((a, b) => scoreModifier(b) - scoreModifier(a)).slice(0, Math.max(2, Math.ceil(pool.length / 2)));
}
function checkDraw(u) {
  if (!(u >= 0 && u <= 1)) fail('BAD_DRAW', 'The random draw must be between 0 and 1');
}
function pick(pool, u) {
  checkDraw(u);
  if (!pool.length) fail('EXCLUDED_FROM_RARITY', 'Body panels have no prefixes');
  return pool[Math.min(pool.length - 1, Math.floor(u * pool.length))];
}
// The prefix band an item of this rarity rolls for the draw uBand, by UPROLL_ODDS.
function rollBand(rarity, uBand) {
  effectiveBand(rarity); // Rejects an unknown rarity.
  checkDraw(uBand);
  const odds = Object.entries(UPROLL_ODDS[rarity]);
  let left = uBand;
  for (const [band, chance] of odds) if ((left -= chance) < 0) return band;
  return odds[odds.length - 1][0]; // Reached at uBand 1 or by floating-point rounding.
}
// A copy of a modifier that states how many bands above the item's own rarity it is.
function markUpRoll(modifier, rarity) {
  const upRollSteps = Math.max(0, BANDS.indexOf(modifier.band) - BANDS.indexOf(effectiveBand(rarity)));
  return { ...clone(modifier), upRolled: upRollSteps > 0, upRollSteps };
}
// Without uBand the roll stays in the item's own band.
function poolFor(entry, kind, rarity, uBand) {
  const band = uBand === undefined ? effectiveBand(rarity) : rollBand(rarity, uBand);
  return modifiersFor(entry, kind, band === effectiveBand(rarity) ? rarity : band); // Passing mythic on keeps its smaller pool.
}
const rollModifier = (entry, kind, rarity, uPick, uBand) => markUpRoll(pick(poolFor(entry, kind, rarity, uBand), uPick), rarity);
function reforgeModifier(entry, kind, rarity, currentId, uPick, uBand) {
  const pool = poolFor(entry, kind, rarity, uBand), others = pool.filter(m => m.id !== currentId);
  return markUpRoll(pick(others.length ? others : pool, uPick), rarity);
}

// ---- Machine shop prices ----

function reforgeCost(entry, rarity, salvageCredits) {
  effectiveBand(rarity);
  const c = REFORGE_CONFIG, price = entry.price || c.defaultPrice;
  return {
    cash: Math.max(c.cashFloors[rarity], Math.round(price * c.multipliers[rarity] / c.cashStep) * c.cashStep),
    credits: Math.max(c.creditFloor, Math.round((salvageCredits || 0) * c.creditShare))
  };
}
function gradeUpInfo(rarity) {
  effectiveBand(rarity);
  return GRADE_UP_COSTS[rarity] && { ...GRADE_UP_COSTS[rarity] };
}

// ---- Reading and applying a modifier ----

// Deltas that count, limited to DELTA_BOUNDS so an edited save cannot exceed the published range.
function readDeltas(mod) {
  return Object.entries((mod && mod.deltas) || {})
    .filter(([key, value]) => own(DELTA_BOUNDS, key) && Number.isFinite(value) && value !== 0)
    .map(([key, value]) => [key, Math.max(DELTA_BOUNDS[key][0], Math.min(DELTA_BOUNDS[key][1], value))]);
}
// 0 is stock or no modifier. Only compare scores of the same catalog item.
function scoreModifier(mod) {
  const score = readDeltas(mod).reduce((total, [key, value]) => {
    const best = Math.max(...DELTA_BOUNDS[key].map(b => isGood(key, b) ? Math.abs(b) : 0));
    return total + (isGood(key, value) ? 1 : -1) * Math.abs(value) / best * DELTA_INFO[key][1];
  }, 0);
  return Math.round(score * 1000) / 10;
}
// One row per delta for the UI: { key, label, value, text, good }.
function formatDeltas(mod) {
  return readDeltas(mod).map(([key, value]) => {
    // Electronics and internals change output, not airflow.
    const label = key === 'flowPct' && ['electronics', 'engine'].includes(mod.group) ? 'output' : DELTA_INFO[key][0];
    const sign = value > 0 ? '+' : '-', size = Math.abs(value);
    return { key, label, value, text: sign + size + (key === 'revDeltaRpm' ? ' ' : '% ') + label, good: isGood(key, value) };
  });
}
/* Returns a copy of a catalog part or swap engine with the modifier's deltas applied to its real stats.
   Always apply to the original catalog entry, never to an earlier result.
   opts.ignoreModifiers (Spec Class) returns an unmodified copy. */
function applyPartModifier(part, modifier, opts = {}) {
  const deltas = opts && opts.ignoreModifiers === true ? [] : readDeltas(modifier);
  if (!deltas.length) return clone(part);
  const copy = copyOf(part), effects = effectsOf(part);
  for (const [key, value] of deltas) if (own(effects, key)) effects[key](copy, value);
  return copy;
}

return { GROUPS, EXCLUDED_BODY_SLOTS, BANDS, UPROLL_ODDS, MODIFIERS, REFORGE_CONFIG, GRADE_UP_COSTS, DELTA_BOUNDS, effectiveBand, groupOf,
  isDropEligible, modifiersFor, rollBand, rollModifier, markUpRoll, reforgeModifier, reforgeCost, gradeUpInfo, scoreModifier, formatDeltas, applyPartModifier };
});
