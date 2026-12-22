#!/usr/bin/env node
'use strict';

/**
 * CINDER Catalog & Build Validator (zero external dependencies).
 *
 * Validates:
 *   - game/data/parts_database.json  vs schema/parts.schema.json
 *   - game/data/car_database.json    vs schema/cars.schema.json
 *   - game/data/engine_swaps.json    vs schema/engines.schema.json
 *   - game/data/engine_specs.json    vs schema/engines.schema.json
 *   - game/data/factory_boost.json   vs schema/engines.schema.json
 *   - Canonical build configs        vs schema/build.schema.json (in --self-test)
 *   - Cross-file integrity, build_data.py stripped fields, fitment/leak checks,
 *     pricing/tier inversions, progression/rarity conflicts, and IP/trademark scan.
 *
 * Usage:
 *   node tools/validate_catalog.cjs             # exits 0 on warnings, non-zero on hard errors
 *   node tools/validate_catalog.cjs --strict    # exits non-zero on warnings OR errors
 *   node tools/validate_catalog.cjs --self-test # runs negative/positive self-tests
 *   node tools/validate_catalog.cjs --json      # outputs JSON summary report
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'game', 'data');
const SCHEMA_DIR = path.join(ROOT, 'schema');
const BUILD_DATA_PY = path.join(ROOT, 'game', 'web', 'sim_lab', 'build_data.py');

const args = new Set(process.argv.slice(2));
const STRICT = args.has('--strict');
const SELF_TEST = args.has('--self-test');
const AS_JSON = args.has('--json');

// ---------------------------------------------------------------------------
// Minimal zero-dependency JSON Schema Draft 2020-12 validator
// ---------------------------------------------------------------------------
function resolvePointer(rootSchema, ref) {
  if (!ref.startsWith('#/')) {
    throw new Error(`Unsupported external $ref: ${ref}`);
  }
  const parts = ref.slice(2).split('/').map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  let cur = rootSchema;
  for (const p of parts) {
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, p)) {
      cur = cur[p];
    } else {
      throw new Error(`Unresolved $ref: ${ref}`);
    }
  }
  return cur;
}

function getType(val) {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  return typeof val;
}

function matchesType(val, expected) {
  const t = getType(val);
  if (expected === 'integer') return t === 'number' && Number.isInteger(val);
  if (expected === 'number') return t === 'number' && Number.isFinite(val);
  return t === expected;
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  if (typeof a === 'object') {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
  }
  return false;
}

function validateSchema(data, schema, rootSchema = schema, loc = '$', errors = [], limit = 50) {
  if (errors.length >= limit) return errors;
  if (schema.$ref) {
    const target = resolvePointer(rootSchema, schema.$ref);
    validateSchema(data, target, rootSchema, loc, errors, limit);
    return errors;
  }
  if (schema.oneOf) {
    let matches = 0;
    for (const sub of schema.oneOf) {
      const subErrs = [];
      validateSchema(data, sub, rootSchema, loc, subErrs, 1);
      if (subErrs.length === 0) matches++;
    }
    if (matches !== 1) {
      errors.push(`${loc}: must match exactly one schema in oneOf (matched ${matches})`);
    }
  }
  if (Object.prototype.hasOwnProperty.call(schema, 'const')) {
    if (!deepEqual(data, schema.const)) {
      errors.push(`${loc}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`);
    }
  }
  if (schema.enum) {
    if (!schema.enum.some((v) => deepEqual(data, v))) {
      errors.push(`${loc}: value ${JSON.stringify(data)} not in enum ${JSON.stringify(schema.enum)}`);
    }
  }
  if (schema.type) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!allowed.some((t) => matchesType(data, t))) {
      errors.push(`${loc}: expected type ${allowed.join('|')}, got ${getType(data)}`);
      return errors;
    }
  }
  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push(`${loc}: ${data} < minimum ${schema.minimum}`);
    }
    if (schema.exclusiveMinimum !== undefined && data <= schema.exclusiveMinimum) {
      errors.push(`${loc}: ${data} <= exclusiveMinimum ${schema.exclusiveMinimum}`);
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push(`${loc}: ${data} > maximum ${schema.maximum}`);
    }
  }
  if (typeof data === 'string') {
    if (schema.minLength !== undefined && data.length < schema.minLength) {
      errors.push(`${loc}: string length ${data.length} < minLength ${schema.minLength}`);
    }
    if (schema.pattern !== undefined) {
      const re = new RegExp(schema.pattern);
      if (!re.test(data)) {
        errors.push(`${loc}: string ${JSON.stringify(data)} does not match pattern ${schema.pattern}`);
      }
    }
  }
  if (Array.isArray(data)) {
    if (schema.minItems !== undefined && data.length < schema.minItems) {
      errors.push(`${loc}: array length ${data.length} < minItems ${schema.minItems}`);
    }
    if (schema.maxItems !== undefined && data.length > schema.maxItems) {
      errors.push(`${loc}: array length ${data.length} > maxItems ${schema.maxItems}`);
    }
    if (schema.uniqueItems) {
      for (let i = 0; i < data.length; i++) {
        for (let j = i + 1; j < data.length; j++) {
          if (deepEqual(data[i], data[j])) {
            errors.push(`${loc}[${j}]: duplicate item ${JSON.stringify(data[j])}`);
            break;
          }
        }
      }
    }
    if (schema.prefixItems) {
      for (let i = 0; i < schema.prefixItems.length && i < data.length; i++) {
        validateSchema(data[i], schema.prefixItems[i], rootSchema, `${loc}[${i}]`, errors, limit);
      }
    }
    if (schema.items) {
      const start = schema.prefixItems ? schema.prefixItems.length : 0;
      for (let i = start; i < data.length; i++) {
        validateSchema(data[i], schema.items, rootSchema, `${loc}[${i}]`, errors, limit);
        if (errors.length >= limit) break;
      }
    }
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    if (schema.required) {
      for (const req of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(data, req)) {
          errors.push(`${loc}: missing required property "${req}"`);
        }
      }
    }
    if (schema.dependentRequired) {
      for (const [key, deps] of Object.entries(schema.dependentRequired)) {
        if (Object.prototype.hasOwnProperty.call(data, key)) {
          for (const dep of deps) {
            if (!Object.prototype.hasOwnProperty.call(data, dep)) {
              errors.push(`${loc}: property "${key}" requires "${dep}"`);
            }
          }
        }
      }
    }
    const props = schema.properties || {};
    for (const [k, v] of Object.entries(data)) {
      if (Object.prototype.hasOwnProperty.call(props, k)) {
        validateSchema(v, props[k], rootSchema, `${loc}.${k}`, errors, limit);
      } else if (schema.additionalProperties === false) {
        errors.push(`${loc}: unexpected additional property "${k}"`);
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        validateSchema(v, schema.additionalProperties, rootSchema, `${loc}.${k}`, errors, limit);
      }
      if (errors.length >= limit) break;
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function parseBuildDataKeepKeys(pyText) {
  const m = pyText.match(/keep\s*=\s*\[([^\]]+)\]/s);
  if (!m) return null;
  const keys = [];
  const re = /['"]([a-zA-Z0-9_]+)['"]/g;
  let match;
  while ((match = re.exec(m[1])) !== null) {
    keys.push(match[1]);
  }
  return new Set(keys);
}

// ---------------------------------------------------------------------------
// Core validation function (pure so --self-test can invoke with mutated data)
// ---------------------------------------------------------------------------
function runValidation(bundle, schemas, buildKeepSet) {
  const errors = [];
  const warnings = [];
  const metrics = {};

  const addError = (code, msg) => errors.push({ code, message: msg });
  const addWarn = (code, msg, details) => warnings.push({ code, message: msg, ...(details ? { details } : {}) });

  const { partsDb, carsDb, swapsDb, specsDb, boostDb } = bundle;

  // 1. JSON Schema checks (hard structural errors)
  const schemaChecks = [
    ['parts_database.json', partsDb, schemas.parts],
    ['car_database.json', carsDb, schemas.cars],
    ['engine_swaps.json', swapsDb, schemas.engines],
    ['engine_specs.json', specsDb, schemas.engines],
    ['factory_boost.json', boostDb, schemas.engines],
  ];
  for (const [label, data, schema] of schemaChecks) {
    const errs = validateSchema(data, schema, schema, '$', [], 40);
    for (const e of errs) addError('SCHEMA', `${label}: ${e}`);
  }

  // Stop semantic checks if core arrays are missing/corrupt
  if (!Array.isArray(partsDb?.parts) || !Array.isArray(carsDb?.cars) || !Array.isArray(swapsDb?.engines) || !Array.isArray(swapsDb?.car_bay_map)) {
    return { errors, warnings, metrics };
  }

  const parts = partsDb.parts;
  const cars = carsDb.cars;
  const swaps = swapsDb.engines;
  const bayMap = swapsDb.car_bay_map;
  const transSwaps = Array.isArray(swapsDb.transmission_swaps) ? swapsDb.transmission_swaps : [];

  metrics.parts_count = parts.length;
  metrics.cars_count = cars.length;
  metrics.swaps_count = swaps.length;
  metrics.trans_swaps_count = transSwaps.length;

  // 2. part_count match
  if (partsDb.part_count !== parts.length) {
    addError('PART_COUNT_MISMATCH', `part_count=${partsDb.part_count} but parts.length=${parts.length}`);
  }

  // 3. Unique IDs
  function checkUnique(arr, field, label) {
    const seen = new Set();
    for (const item of arr) {
      const id = item[field];
      if (!id) {
        addError('MISSING_ID', `${label}: missing ${field}`);
      } else if (seen.has(id)) {
        addError('DUPLICATE_ID', `${label}: duplicate ${field} "${id}"`);
      }
      seen.add(id);
    }
    return seen;
  }
  const partIds = checkUnique(parts, 'id', 'parts_database');
  const carIds = checkUnique(cars, 'id', 'car_database');
  const swapIds = checkUnique(swaps, 'id', 'engine_swaps.engines');
  const bayCarIds = checkUnique(bayMap, 'car_id', 'engine_swaps.car_bay_map');
  checkUnique(transSwaps, 'id', 'engine_swaps.transmission_swaps');

  const partById = new Map(parts.map((p) => [p.id, p]));
  const carById = new Map(cars.map((c) => [c.id, c]));
  const swapById = new Map(swaps.map((e) => [e.id, e]));

  // 4. Valid subcategories & slots + ghost subcategories
  const subCounts = new Map();
  for (const p of parts) {
    subCounts.set(p.subcategory, (subCounts.get(p.subcategory) || 0) + 1);
    if (p.category === 'weight_reduction' && !p.slot) {
      addError('MISSING_SLOT', `weight_reduction part "${p.id}" missing slot`);
    }
  }
  const validCategories = partsDb.categories || {};
  const ghostCats = [];
  for (const [cat, subObj] of Object.entries(validCategories)) {
    for (const [sub, declaredCount] of Object.entries(subObj || {})) {
      if (declaredCount === 0 || !subCounts.has(sub)) {
        ghostCats.push(`${cat}.${sub}`);
        addWarn('GHOST_SUBCATEGORY', `categories.${cat}.${sub} has 0 parts`);
      }
    }
  }
  const treeTypeIds = new Set();
  const ghostTree = [];
  for (const g of partsDb.catalog_tree || []) {
    for (const s of g.sections || []) {
      for (const t of s.types || []) {
        treeTypeIds.add(t.id);
        if (t.count === 0 || !subCounts.has(t.id)) {
          ghostTree.push(t.id);
          addWarn('GHOST_TREE_TYPE', `catalog_tree type "${t.id}" has 0 parts`);
        } else if (t.count !== subCounts.get(t.id)) {
          addError('TREE_COUNT_MISMATCH', `catalog_tree "${t.id}" declares count=${t.count}, actual=${subCounts.get(t.id)}`);
        }
      }
    }
  }
  for (const p of parts) {
    if (!treeTypeIds.has(p.subcategory)) {
      addError('UNKNOWN_SUBCATEGORY', `part "${p.id}" subcategory "${p.subcategory}" not found in catalog_tree`);
    }
  }
  metrics.ghost_subcategories_categories = ghostCats.length;
  metrics.ghost_subcategories_tree = ghostTree.length;

  // 5. engine_groups coverage
  const egCars = partsDb.engine_groups?.cars || {};
  const egSwaps = partsDb.engine_groups?.swaps || {};
  for (const id of carIds) {
    if (!Object.prototype.hasOwnProperty.call(egCars, id)) {
      addError('ENGINE_GROUP_MISSING', `car "${id}" missing from parts_database.engine_groups.cars`);
    }
  }
  for (const id of Object.keys(egCars)) {
    if (!carIds.has(id)) addError('ENGINE_GROUP_ORPHAN', `engine_groups.cars has unknown car "${id}"`);
  }
  for (const id of swapIds) {
    if (!Object.prototype.hasOwnProperty.call(egSwaps, id)) {
      addError('ENGINE_GROUP_MISSING', `swap "${id}" missing from parts_database.engine_groups.swaps`);
    }
  }
  for (const id of Object.keys(egSwaps)) {
    if (!swapIds.has(id)) addError('ENGINE_GROUP_ORPHAN', `engine_groups.swaps has unknown swap "${id}"`);
  }
  metrics.engine_groups_cars = Object.keys(egCars).length;
  metrics.engine_groups_swaps = Object.keys(egSwaps).length;

  // 6. car_bay_map 1:1 coverage
  for (const id of carIds) {
    if (!bayCarIds.has(id)) addError('BAY_MAP_MISSING', `car "${id}" missing from engine_swaps.car_bay_map`);
  }
  for (const id of bayCarIds) {
    if (!carIds.has(id)) addError('BAY_MAP_ORPHAN', `car_bay_map has unknown car_id "${id}"`);
  }
  metrics.bay_map_count = bayMap.length;

  // 7. engine_specs & factory_boost coverage
  const specCars = specsDb.cars || {};
  const specSwaps = specsDb.swaps || {};
  const missingSpecCars = [...carIds].filter((id) => !Object.prototype.hasOwnProperty.call(specCars, id));
  const missingSpecSwaps = [...swapIds].filter((id) => !Object.prototype.hasOwnProperty.call(specSwaps, id));
  for (const id of missingSpecCars) {
    const c = carById.get(id);
    if (c && c.aspiration === 'Electric') {
      addWarn('ENGINE_SPEC_EV_OMITTED', `EV car "${id}" omitted from engine_specs.cars`);
    } else {
      addError('ENGINE_SPEC_MISSING', `ICE car "${id}" missing from engine_specs.cars`);
    }
  }
  for (const id of missingSpecSwaps) {
    const s = swapById.get(id);
    if (s && s.aspiration === 'Electric') {
      addWarn('ENGINE_SPEC_EV_OMITTED', `EV swap "${id}" omitted from engine_specs.swaps`);
    } else {
      addError('ENGINE_SPEC_MISSING', `ICE swap "${id}" missing from engine_specs.swaps`);
    }
  }
  for (const id of Object.keys(specCars)) {
    if (!carIds.has(id)) addError('ENGINE_SPEC_ORPHAN', `engine_specs.cars has unknown car "${id}"`);
  }
  for (const id of Object.keys(specSwaps)) {
    if (!swapIds.has(id)) addError('ENGINE_SPEC_ORPHAN', `engine_specs.swaps has unknown swap "${id}"`);
  }

  const fbCars = boostDb.cars || {};
  const fbSwaps = boostDb.swaps || {};
  const turboCars = cars.filter((c) => /turbo/i.test(c.aspiration));
  const turboSwaps = swaps.filter((e) => /turbo/i.test(e.aspiration));
  for (const c of turboCars) {
    if (!Object.prototype.hasOwnProperty.call(fbCars, c.id)) {
      addError('FACTORY_BOOST_MISSING', `turbo car "${c.id}" missing from factory_boost.cars`);
    }
  }
  for (const e of turboSwaps) {
    if (!Object.prototype.hasOwnProperty.call(fbSwaps, e.id)) {
      addError('FACTORY_BOOST_MISSING', `turbo swap "${e.id}" missing from factory_boost.swaps`);
    }
  }
  metrics.engine_specs_cars = Object.keys(specCars).length;
  metrics.engine_specs_swaps = Object.keys(specSwaps).length;
  metrics.factory_boost_cars = Object.keys(fbCars).length;
  metrics.factory_boost_swaps = Object.keys(fbSwaps).length;

  // 8. Swap redline sync
  for (const e of swaps) {
    const sp = specSwaps[e.id];
    if (sp && sp.redline_rpm !== undefined && sp.redline_rpm !== e.redline_rpm) {
      addError('SWAP_REDLINE_MISMATCH', `swap "${e.id}": engine_swaps=${e.redline_rpm} != engine_specs=${sp.redline_rpm}`);
    }
    if (typeof e.description === 'string') {
      const m = e.description.match(/([\d,]+)\s*rpm\s*redline/i);
      if (m) {
        const descRpm = parseInt(m[1].replace(/,/g, ''), 10);
        if (descRpm !== e.redline_rpm) {
          addWarn('SWAP_REDLINE_TEXT_DRIFT', `swap "${e.id}" description says ${descRpm} rpm vs field ${e.redline_rpm} rpm`);
        }
      }
    }
  }

  // 9. Exact fields stripped by build_data.py
  const stripped = new Map();
  if (buildKeepSet) {
    for (const p of parts) {
      for (const k of Object.keys(p)) {
        if (!buildKeepSet.has(k)) {
          stripped.set(k, (stripped.get(k) || 0) + 1);
        }
      }
    }
    metrics.build_data_stripped_fields = [...stripped.keys()].sort();
    metrics.build_data_stripped_count = stripped.size;
    addWarn(
      'BUILD_DATA_STRIPPED_FIELDS',
      `build_data.py strips ${stripped.size} part field(s) when exporting data.json`,
      Object.fromEntries([...stripped.entries()].sort((a, b) => a[0].localeCompare(b[0])))
    );
  }

  // 10. Diesel leaks (ITB, cutouts, methanol)
  const dieselLeakIds = [];
  for (const p of parts) {
    const isItb = p.id === 'intake_individual_throttle_bodies_kit';
    const isCutout = p.id === 'exhaust_burnout_cutouts';
    const isMeth = p.category === 'methanol' || p.id.includes('methanol');
    if (isItb || isCutout || isMeth) {
      const blocksDiesel = Array.isArray(p.fit?.not_groups) && p.fit.not_groups.includes('diesel');
      if (!blocksDiesel) {
        dieselLeakIds.push(p.id);
        addWarn('DIESEL_LEAK', `part "${p.id}" does not block group "diesel" in fit.not_groups`);
      }
    }
  }
  metrics.diesel_leaks = dieselLeakIds;

  // 11. Rotary leaks (26B centrifugal, ITB, twin parallel)
  const rotaryLeakIds = [];
  const eng26b = swapById.get('eng_26b');
  if (eng26b) {
    for (const p of parts) {
      const isCent = p.charger_type === 'centrifugal_front';
      const isItb = p.id === 'intake_individual_throttle_bodies_kit';
      const isTwinParallel = p.turbo_type === 'twin_parallel' || /twin_parallel/.test(p.id);
      if (isCent || isItb || isTwinParallel) {
        const blocksRotary =
          (Array.isArray(p.fit?.not_groups) && p.fit.not_groups.includes('rotary')) ||
          (Array.isArray(p.compat?.excludes_layouts) && p.compat.excludes_layouts.some((l) => /rotary/i.test(l))) ||
          (Array.isArray(p.fit?.groups) && !p.fit.groups.includes('rotary'));
        if (!blocksRotary) {
          rotaryLeakIds.push(p.id);
          addWarn('ROTARY_26B_LEAK', `part "${p.id}" can fit 2.6L NA rotary eng_26b (no rotary exclusion)`);
        }
      }
    }
  }
  metrics.rotary_26b_leaks = rotaryLeakIds;

  // 12. turbo_manifold wrongly listing "Supercharged"
  for (const p of parts.filter((x) => x.subcategory === 'turbo_manifold')) {
    if (Array.isArray(p.compat?.aspiration) && p.compat.aspiration.includes('Supercharged')) {
      addWarn('TURBO_MANIFOLD_SUPERCHARGED', `turbo_manifold "${p.id}" lists "Supercharged" in compat.aspiration`);
    }
  }

  // 13. blow_off_valve missing "centrifugal"
  for (const p of parts.filter((x) => x.subcategory === 'blow_off_valve')) {
    if (!p.needs?.any_of?.includes('centrifugal')) {
      addWarn('BOV_MISSING_CENTRIFUGAL', `blow_off_valve "${p.id}" missing "centrifugal" in needs.any_of`);
    }
  }

  // 14. supercharger_scoop_hat_drag_kit matching centrifugal
  const scoop = partById.get('supercharger_scoop_hat_drag_kit');
  if (scoop && scoop.needs?.any_of?.includes('supercharger')) {
    addWarn(
      'SCOOP_HAT_MATCHES_CENTRIFUGAL',
      `supercharger_scoop_hat_drag_kit requires any_of=["supercharger"], which matches centrifugal kits (should require PD/drag blower only)`
    );
  }

  // 15. supercharger_rb_1_0 / ts_4_5 displacement ranges
  const rb10 = partById.get('supercharger_rb_1_0_mini_roots');
  const ts45 = partById.get('supercharger_ts_4_5_screw');
  if (rb10 && rb10.compat?.displacement_l?.[0] > 1.0) {
    addWarn('SC_DISPLACEMENT_RANGE', `${rb10.id} min displacement=${rb10.compat.displacement_l[0]}L blocks sub-1.4L engines`);
  }
  if (ts45 && ts45.compat?.displacement_l?.[0] <= 1.4) {
    addWarn('SC_DISPLACEMENT_RANGE', `${ts45.id} min displacement=${ts45.compat.displacement_l[0]}L allows tiny engines on a 4.5L race twin-screw`);
  }

  // 16. Swap valvetrain: "n/a"
  const swapVtNa = swaps.filter((e) => e.valvetrain === 'n/a').map((e) => e.id);
  metrics.swap_valvetrain_na = swapVtNa;
  for (const id of swapVtNa) {
    addWarn('SWAP_VALVETRAIN_NA', `swap "${id}" uses valvetrain="n/a" (recommend "rotary" or "electric")`);
  }

  // 17. car_bay_map anomalies (993 Turbo front_long, transverse AWD tagged front_long, EV front_long)
  const knownTransverseAwd = new Set([
    'mitsubishi_3000gt_vr_4_z16a_1991',
    'mitsubishi_eclipse_gsx_2g_1995',
    'mitsubishi_lancer_evolution_ix_mr_ct9a_2006',
    'mitsubishi_lancer_evolution_x_gsr_cz4a_2008',
    'toyota_celica_gt_four_st205_1994',
  ]);
  const bayAnomalies = [];
  for (const b of bayMap) {
    const c = carById.get(b.car_id);
    if (!c) continue;
    if (b.car_id === 'porsche_911_turbo_993_1996' && b.stock_mount === 'front_long') {
      bayAnomalies.push(`${b.car_id}:rear_long_expected`);
      addWarn('BAY_MAP_ANOMALY', `car_bay_map "${b.car_id}" is tagged stock_mount="front_long" (should be "rear_long")`);
    }
    if (knownTransverseAwd.has(b.car_id) && b.stock_mount === 'front_long') {
      bayAnomalies.push(`${b.car_id}:front_trans_expected`);
      addWarn('BAY_MAP_ANOMALY', `car_bay_map "${b.car_id}" (transverse AWD) tagged stock_mount="front_long" (should be "front_trans")`);
    }
    if (c.aspiration === 'Electric' && b.stock_mount === 'front_long') {
      bayAnomalies.push(`${b.car_id}:ev_mount_placeholder`);
      addWarn('BAY_MAP_EV_PLACEHOLDER', `car_bay_map "${b.car_id}" (EV) uses placeholder stock_mount="front_long"`);
    }
  }
  metrics.bay_map_anomalies = bayAnomalies.length;

  // 18. Eight verified findings from core/fitment.js (t3/46ea4793, commit abea6bd)
  // Finding 1: Intercoolers & methanol contradiction (needs=no-effect vs compat.aspiration blocks NA)
  const f1 = parts.filter((p) => (p.subcategory === 'intercooler' || p.subcategory === 'methanol_system') && Array.isArray(p.compat?.aspiration) && !p.compat.aspiration.includes('NA') && p.needs?.any_of?.includes('boost'));
  if (f1.length > 0) {
    addWarn('FITMENT_F1_IC_METH_NA', `${f1.length} intercooler/methanol part(s) say "no effect on NA" in needs, but compat.aspiration blocks NA outright`, f1.map((p) => p.id));
  }
  metrics.fitment_f1_count = f1.length;

  // Finding 2: Rotary turbo kits blocked by displacement min on 1.3L rotaries (incl. FD RX-7)
  const f2 = parts.filter((p) => p.subcategory === 'multi_turbo' && p.compat?.displacement_l?.[0] > 1.3);
  if (f2.length > 0) {
    addWarn('FITMENT_F2_ROTARY_MULTI_TURBO', `${f2.length}/3 multi_turbo kits block 1.3L rotaries (incl. FD RX-7) via displacement_l min`, f2.map((p) => `${p.id} (min ${p.compat.displacement_l[0]}L)`));
  }
  metrics.fitment_f2_count = f2.length;

  // Finding 3: Missing explicit fields (cars[].fuel, itb_factory, engine-side factory_tier)
  const carsMissingFuel = cars.filter((c) => !c.fuel).length;
  const carsMissingItb = cars.filter((c) => c.itb_factory === undefined).length;
  const swapsMissingItb = swaps.filter((e) => e.itb_factory === undefined).length;
  const swapsMissingFactoryTier = swaps.filter((e) => e.factory_tier === undefined).length;
  if (carsMissingFuel > 0) addWarn('FITMENT_F3_MISSING_CAR_FUEL', `${carsMissingFuel}/${cars.length} cars missing explicit "fuel" field`);
  if (carsMissingItb > 0 || swapsMissingItb > 0) addWarn('FITMENT_F3_MISSING_ITB_FACTORY', `Missing "itb_factory" on ${carsMissingItb} cars and ${swapsMissingItb} swaps (e.g. eng_f1_v10)`);
  if (swapsMissingFactoryTier > 0) addWarn('FITMENT_F3_MISSING_SWAP_FACTORY_TIER', `${swapsMissingFactoryTier}/${swaps.length} swaps missing engine-side "factory_tier"`);
  metrics.missing_car_fuel = carsMissingFuel;
  metrics.missing_swap_factory_tier = swapsMissingFactoryTier;

  // Finding 4: Rules that never trigger (valvetrain_req only on solid-roller cam; no tire <= max factory_grip)
  const vtReqParts = parts.filter((p) => p.valvetrain_req);
  addWarn('FITMENT_F4_DEAD_VALVETRAIN_REQ', `valvetrain_req is only set on ${vtReqParts.length} part(s) (redundant with fit.groups)`, vtReqParts.map((p) => `${p.id}=${p.valvetrain_req}`));
  const maxFactoryGrip = Math.max(...(carsDb.factory_baseline?.factory_grip || [1]));
  const tires = parts.filter((p) => p.subcategory === 'tire');
  const factoryEquivTires = tires.filter((t) => (t.stats?.grip_mult || 0) <= maxFactoryGrip);
  if (factoryEquivTires.length === 0) {
    addWarn('FITMENT_F4_NO_FACTORY_EQUIV_TIRE', `0/${tires.length} tires have grip_mult <= max factory_grip (${maxFactoryGrip}); lowest is ${Math.min(...tires.map((t) => t.stats?.grip_mult || 99))}`);
  }

  // Finding 5: Drag chassis parts unconstrained by drivetrain / engine location
  const dragChassisIds = [
    'suspension_wheelie_bars',
    'chassis_ladder_bars',
    'chassis_4_link_conversion',
    'chassis_pro_4_link',
    'chassis_chromoly_back_half',
  ];
  const badDragChassis = dragChassisIds.filter((id) => {
    const p = partById.get(id);
    return p && !p.fit?.drivetrain;
  });
  if (badDragChassis.length > 0) {
    addWarn('FITMENT_F5_DRAG_CHASSIS_UNCONSTRAINED', `${badDragChassis.length} drag chassis part(s) lack drivetrain restrictions (fit FWD/AWD)`, badDragChassis);
  }
  const rear9 = partById.get('drivetrain_billet_9in_drag_rear_end');
  if (rear9 && !rear9.fit?.not_cars && !rear9.fit?.not_groups && !(rear9.fit?.drivetrain?.every((d) => d === 'RWD'))) {
    // Even if drivetrain is ['RWD'], mid/rear-engine RWD cars share 'RWD' or 'RWD-Mid'/'RWD-Rear' check note
  }
  if (rear9) {
    addWarn('FITMENT_F5_9IN_MID_REAR', `drivetrain_billet_9in_drag_rear_end lists fit.drivetrain=${JSON.stringify(rear9.fit?.drivetrain)}; verify mid-/rear-engine exclusions`);
  }

  // Finding 6: Suspect dohc valvetrain labels
  const suspectCars = [
    'volkswagen_golf_gti_mk1_1983',
    'bmw_2002tii_e10_1971',
    'nissan_fairlady_z_240z_s30_1970',
    'porsche_944_turbo_951_1986',
    'porsche_911_carrera_rs_2_7_classic_1973',
    'porsche_911_turbo_993_1996',
    'mini_cooper_s_r53_2002',
  ];
  const suspectHits = [];
  for (const id of suspectCars) {
    const c = carById.get(id);
    if (c && c.valvetrain === 'dohc') suspectHits.push(`${id} (${c.engine_code})`);
  }
  const j35 = swapById.get('eng_kaze_v6_3_5l_na');
  if (j35 && j35.valvetrain === 'dohc') suspectHits.push(`eng_kaze_v6_3_5l_na (J35 swap)`);
  if (suspectHits.length > 0) {
    addWarn('FITMENT_F6_SUSPECT_DOHC', `${suspectHits.length} engine(s) marked "dohc" are likely single-cam (SOHC)`, suspectHits);
  }
  metrics.suspect_dohc_count = suspectHits.length;

  // Finding 7: ECU bundled on swaps
  const bundled = swapsDb.swap_rules?.auto_bundled_parts || [];
  if (bundled.some((s) => /ecu_minimum_tier/i.test(s))) {
    addWarn('FITMENT_F7_SWAP_BUNDLED_ECU', `swap_rules.auto_bundled_parts mentions "${bundled.find((s) => /ecu_minimum_tier/i.test(s))}" — owner decision needed on whether bundled ECU counts`);
  }

  // Finding 8: Dual-motor EV swap drivetrain conversion ambiguity
  const evSwap = swapById.get('eng_thunder_dual_motor_motor_ev');
  if (evSwap && evSwap.converts_drivetrain === undefined) {
    addWarn('FITMENT_F8_EV_SWAP_DRIVETRAIN', `eng_thunder_dual_motor_motor_ev does not specify whether it converts RWD to AWD`);
  }

  // Finding 9 (Branch 06 boost.js): All 8 intercoolers restrict flow less than R2's lossless STOCK_COOLER
  const STOCK_COOLER = { rated_hp: 350, drop: 1.0 };
  const flowOf = (hp) => hp * 0.00075;
  const coolers = parts.filter((p) => p.subcategory === 'intercooler');
  const stockAt1k = STOCK_COOLER.drop * (flowOf(1000) / flowOf(STOCK_COOLER.rated_hp)) ** 2;
  const lowerDropCoolers = coolers.filter((c) => {
    const d = c.stats?.pressure_drop_psi;
    const r = c.stats?.rated_hp;
    if (d == null || !r) return false;
    return d * (flowOf(1000) / flowOf(r)) ** 2 < stockAt1k;
  });
  if (lowerDropCoolers.length > 0) {
    addWarn(
      'BOOST06_INTERCOOLER_DROP',
      `${lowerDropCoolers.length}/${coolers.length} catalog intercoolers have lower pressure drop than Branch 06 STOCK_COOLER (350 hp / 1.0 psi); clamping pipeDrop >= 0 ties all upgraded coolers to stock in steady pulls`
    );
  }
  metrics.coolers_below_stock_drop = lowerDropCoolers.length;

  // 19. Duplicate / colliding part names (normalized without "Billet")
  const exactNames = new Map();
  const normNames = new Map();
  const normName = (s) => s.toLowerCase().replace(/\bbillet\b/g, '').replace(/\s+/g, ' ').trim();
  for (const p of parts) {
    if (typeof p.name !== 'string') continue;
    const ek = `${p.subcategory}|${p.name.toLowerCase()}`;
    exactNames.set(ek, [...(exactNames.get(ek) || []), p.id]);
    const nk = `${p.subcategory}|${normName(p.name)}`;
    normNames.set(nk, [...(normNames.get(nk) || []), `${p.id} ("${p.name}")`]);
  }
  for (const [k, ids] of exactNames.entries()) {
    if (ids.length > 1) addWarn('DUPLICATE_PART_NAME', `Exact duplicate part name in ${k}: ${ids.join(', ')}`);
  }
  const collisions = [];
  for (const [k, list] of normNames.entries()) {
    if (list.length > 1) {
      collisions.push({ key: k, parts: list });
      addWarn('COLLIDING_PART_NAME', `Near-identical part names in ${k}: ${list.join(' vs ')}`);
    }
  }
  metrics.name_collisions = collisions.length;

  // 20. Tier / price inversions + specific economy anomalies
  const bySub = new Map();
  for (const p of parts) {
    bySub.set(p.subcategory, [...(bySub.get(p.subcategory) || []), p]);
  }
  const inversions = [];
  for (const [sub, arr] of bySub.entries()) {
    const sorted = [...arr].sort((a, b) => a.tier - b.tier || a.price - b.price);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (sorted[j].tier > sorted[i].tier && sorted[j].price < sorted[i].price) {
          inversions.push(`${sub}: ${sorted[i].id} (T${sorted[i].tier} $${sorted[i].price}) > ${sorted[j].id} (T${sorted[j].tier} $${sorted[j].price})`);
        }
      }
    }
  }
  if (inversions.length > 0) {
    addWarn('TIER_PRICE_INVERSION', `${inversions.length} within-subcategory tier/price inversion(s)`, inversions);
  }
  metrics.tier_price_inversions = inversions.length;

  const vnt = partById.get('turbo_kt_30v_variable_vane');
  const t6870 = partById.get('turbo_68_70_billet');
  const twinKit = partById.get('turbo_twin_parallel_kit_kt_35_x2');
  const t6766 = partById.get('turbo_kt_45_big_single');
  const truckCam = partById.get('internals_truck_cam');
  const s1Cam = partById.get('internals_stage_1_cam');
  if (vnt && t6870 && vnt.price > t6870.price) {
    addWarn('PRICE_ANOMALY_VNT', `Variable-Vane Turbo ($${vnt.price}, ${vnt.rating?.value} hp) costs more than 6870 Billet ($${t6870.price}, ${t6870.rating?.value} hp)`);
  }
  if (twinKit && t6766 && twinKit.rating?.value === t6766.rating?.value && twinKit.price > t6766.price) {
    addWarn('PRICE_ANOMALY_TWIN', `Twin Turbo Kit ($${twinKit.price}) shares exact ${twinKit.rating?.value} hp rating with 6766 Turbo ($${t6766.price})`);
  }
  if (truckCam && s1Cam && truckCam.tier === s1Cam.tier && truckCam.price < s1Cam.price) {
    addWarn('PRICE_ANOMALY_CAM', `Truck Cam (T${truckCam.tier} $${truckCam.price}, empty rating) vs Stage 1 Camshafts (T${s1Cam.tier} $${s1Cam.price}, +${s1Cam.rating?.value} hp)`);
  }
  const tirePrices = parts.filter((p) => p.subcategory === 'tire').map((p) => p.price);
  const wheelPrices = parts.filter((p) => p.subcategory === 'wheel').map((p) => p.price);
  if (tirePrices.length && wheelPrices.length && Math.max(...tirePrices) < Math.min(...wheelPrices)) {
    addWarn('PRICE_ANOMALY_TIRES', `All tires ($${Math.min(...tirePrices)}–$${Math.max(...tirePrices)}) cost less than cheapest wheel ($${Math.min(...wheelPrices)}) and scoop hat ($${scoop?.price})`);
  }

  // 21. rarity_rolls stat-scaling vs 09-02 conflict
  const rolls = partsDb.rarity_rolls || {};
  const maxRoll = Math.max(...Object.values(rolls).flatMap((pair) => Array.isArray(pair) ? pair : []));
  if (maxRoll > 1.0) {
    addWarn('RARITY_STAT_SCALING_09_02', `rarity_rolls scales mechanical stats up to ${maxRoll}x (legendary), conflicting with 09-02 rule that rarity must not boost power`);
  }
  metrics.rarity_max_mult = maxRoll;

  // 22. level_req count (deprecated per no-level-walls rule)
  const levelReqPresent = parts.filter((p) => p.level_req !== undefined).length;
  const levelReqGt1 = parts.filter((p) => typeof p.level_req === 'number' && p.level_req > 1).length;
  if (levelReqPresent > 0) {
    addWarn('DEPRECATED_LEVEL_REQ', `level_req present on ${levelReqPresent}/${parts.length} parts (${levelReqGt1} with level_req > 1); deprecated by no-level-walls rule`);
  }
  metrics.level_req_present = levelReqPresent;
  metrics.level_req_gt_1 = levelReqGt1;

  // 23. Blank/empty ratings & blank brands (data hygiene)
  const emptyRatings = parts.filter((p) => !p.rating || Object.keys(p.rating).length === 0).length;
  const blankBrands = parts.filter((p) => !p.brand).map((p) => p.id);
  metrics.empty_or_missing_ratings = emptyRatings;
  metrics.blank_brands = blankBrands.length;
  if (emptyRatings > 0) addWarn('HYGIENE_EMPTY_RATINGS', `${emptyRatings}/${parts.length} parts have missing or empty {} rating`);
  if (blankBrands.length > 0) addWarn('HYGIENE_BLANK_BRANDS', `${blankBrands.length} parts have blank brand ""`, blankBrands);

  // 24. IP / trademark scanner
  const carsBlankGameName = cars.filter((c) => !c.game_name || !c.game_name.trim()).length;
  const swapsDevRef = swaps.filter((e) => e.dev_reference).length;
  const swapsRealDesig = swaps.filter((e) => e.real_designation === true).length;
  const transDevRef = transSwaps.filter((t) => t.dev_reference).length;
  const transRealDesig = transSwaps.filter((t) => t.real_designation === true).length;
  const tesraSwap = swaps.find((e) => /tesra/i.test(`${e.game_name} ${e.item_name}`));
  if (carsBlankGameName > 0) addWarn('IP_CAR_BLANK_GAME_NAME', `${carsBlankGameName}/${cars.length} cars have blank game_name (shipping placeholder)`);
  if (swapsDevRef > 0 || swapsRealDesig > 0) addWarn('IP_SWAP_DEV_REF', `${swapsDevRef}/${swaps.length} swaps carry dev_reference; ${swapsRealDesig}/${swaps.length} flagged real_designation=true${tesraSwap ? ' (incl. "TESRA EV")' : ''}`);
  if (transDevRef > 0 || transRealDesig > 0) addWarn('IP_TRANS_DEV_REF', `${transDevRef}/${transSwaps.length} transmission swaps carry dev_reference; ${transRealDesig}/${transSwaps.length} flagged real_designation=true`);

  const ipPatterns = [
    'Garret', 'Wipple', 'Precizion', 'ProCharge', 'Magnusyn',
    'Injector Dynamix', 'TyAL', 'Reedy', 'Kumo',
    'TVS 2300', 'TVS 2650', 'W140AX', 'W185AX', 'W245AX',
    'G30', 'G40', 'P-1SC-1', 'D-1X', 'F-1X',
    'ID1700', 'ID2600', 'MV-S', 'MV-R',
    'Profec', 'ET Street R', 'Terminator X', 'Dominator',
  ];
  const ipHits = [];
  for (const term of ipPatterns) {
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const matched = parts.filter((p) => re.test([p.name, p.brand, p.description, p.note, p.old_name].filter(Boolean).join(' '))).map((p) => p.id);
    if (matched.length > 0) ipHits.push({ term, count: matched.length, parts: matched });
  }
  if (ipHits.length > 0) {
    const totalAffected = new Set(ipHits.flatMap((h) => h.parts)).size;
    addWarn('IP_PARTS_BRAND_SKU_SCAN', `Matched ${ipHits.length} sound-alike brand / real SKU term(s) across ${totalAffected} unique part(s)`, ipHits);
    metrics.ip_terms_matched = ipHits.length;
    metrics.ip_unique_parts = totalAffected;
  }

  return { errors, warnings, metrics };
}

// ---------------------------------------------------------------------------
// Self-test mode
// ---------------------------------------------------------------------------
function runSelfTest(bundle, schemas, buildKeepSet) {
  const results = [];
  const check = (name, fn) => {
    try {
      fn();
      results.push({ name, pass: true });
    } catch (err) {
      results.push({ name, pass: false, error: err.message });
    }
  };

  // Helper to clone JSON safely
  const clone = (x) => JSON.parse(JSON.stringify(x));

  // 1. Valid canonical build config passes
  const validBuild = {
    schema_version: '1.0.0',
    car: 'toyota_supra_turbo_a80_1993',
    engine: 'stock',
    parts: ['turbo_kt_45_big_single', 'intercooler_front_mount_3_5in_core'],
    mode: 'dyno',
    boost: { target_psi: 22, bov_spring: 'medium', flat_shift: false },
    nos: { armed: false, shot_hp: 0 },
    tune: { afr_wot: 11.5, timing_offset_deg: 0, shift_rpm: 7000, protect: true },
    metadata: { name: 'Baseline A80 6766' },
  };
  check('valid build config passes build.schema.json', () => {
    const errs = validateSchema(validBuild, schemas.build, schemas.build);
    assert.strictEqual(errs.length, 0, `Unexpected errors: ${errs.join('; ')}`);
  });

  // 2. Build config embedding part objects instead of IDs fails
  check('build config with embedded part object fails', () => {
    const bad = clone(validBuild);
    bad.parts = [{ id: 'turbo_kt_45_big_single', hp: 620 }];
    const errs = validateSchema(bad, schemas.build, schemas.build);
    assert.ok(errs.length > 0, 'Expected schema error for embedded part object');
  });

  // 3. Build config with wrong schema_version fails
  check('build config with wrong schema_version fails', () => {
    const bad = clone(validBuild);
    bad.schema_version = '2.0.0';
    const errs = validateSchema(bad, schemas.build, schemas.build);
    assert.ok(errs.length > 0, 'Expected schema error for wrong schema_version');
  });

  // 4. Build config with duplicate part IDs fails
  check('build config with duplicate part IDs fails', () => {
    const bad = clone(validBuild);
    bad.parts = ['turbo_kt_45_big_single', 'turbo_kt_45_big_single'];
    const errs = validateSchema(bad, schemas.build, schemas.build);
    assert.ok(errs.some((e) => /duplicate/i.test(e)), 'Expected duplicate item error');
  });

  // 5. Build config with invalid mode fails
  check('build config with invalid mode fails', () => {
    const bad = clone(validBuild);
    bad.mode = 'drift';
    const errs = validateSchema(bad, schemas.build, schemas.build);
    assert.ok(errs.length > 0, 'Expected enum error for mode');
  });

  // 6. Malformed catalog: duplicate part ID fails with DUPLICATE_ID
  check('malformed catalog with duplicate part ID fails', () => {
    const badBundle = clone(bundle);
    badBundle.partsDb.parts.push(clone(badBundle.partsDb.parts[0]));
    badBundle.partsDb.part_count = badBundle.partsDb.parts.length;
    const res = runValidation(badBundle, schemas, buildKeepSet);
    assert.ok(res.errors.some((e) => e.code === 'DUPLICATE_ID'), 'Expected DUPLICATE_ID hard error');
  });

  // 7. Malformed catalog: mismatched part_count fails
  check('malformed catalog with mismatched part_count fails', () => {
    const badBundle = clone(bundle);
    badBundle.partsDb.part_count = 999;
    const res = runValidation(badBundle, schemas, buildKeepSet);
    assert.ok(res.errors.some((e) => e.code === 'PART_COUNT_MISMATCH'), 'Expected PART_COUNT_MISMATCH hard error');
  });

  // 8. Malformed catalog: missing bay map entry fails
  check('malformed catalog missing car_bay_map entry fails', () => {
    const badBundle = clone(bundle);
    badBundle.swapsDb.car_bay_map.pop();
    const res = runValidation(badBundle, schemas, buildKeepSet);
    assert.ok(res.errors.some((e) => e.code === 'BAY_MAP_MISSING'), 'Expected BAY_MAP_MISSING hard error');
  });

  // 9. Malformed catalog: swap redline mismatch fails
  check('malformed catalog with swap redline mismatch fails', () => {
    const badBundle = clone(bundle);
    badBundle.specsDb.swaps.eng_kaze_i6_3_0l_tt.redline_rpm = 9999;
    const res = runValidation(badBundle, schemas, buildKeepSet);
    assert.ok(res.errors.some((e) => e.code === 'SWAP_REDLINE_MISMATCH'), 'Expected SWAP_REDLINE_MISMATCH hard error');
  });

  // 10. Malformed catalog: missing required part field fails SCHEMA
  check('malformed catalog missing required part field fails SCHEMA', () => {
    const badBundle = clone(bundle);
    delete badBundle.partsDb.parts[0].name;
    const res = runValidation(badBundle, schemas, buildKeepSet);
    assert.ok(res.errors.some((e) => e.code === 'SCHEMA'), 'Expected SCHEMA hard error');
  });

  const failed = results.filter((r) => !r.pass);
  console.log(`SELF-TEST: ${results.length - failed.length}/${results.length} passed`);
  for (const r of results) {
    console.log(`  [${r.pass ? 'PASS' : 'FAIL'}] ${r.name}${r.error ? ' -> ' + r.error : ''}`);
  }
  process.exit(failed.length === 0 ? 0 : 1);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  const bundle = {
    partsDb: loadJson(path.join(DATA_DIR, 'parts_database.json')),
    carsDb: loadJson(path.join(DATA_DIR, 'car_database.json')),
    swapsDb: loadJson(path.join(DATA_DIR, 'engine_swaps.json')),
    specsDb: loadJson(path.join(DATA_DIR, 'engine_specs.json')),
    boostDb: loadJson(path.join(DATA_DIR, 'factory_boost.json')),
  };
  const schemas = {
    parts: loadJson(path.join(SCHEMA_DIR, 'parts.schema.json')),
    cars: loadJson(path.join(SCHEMA_DIR, 'cars.schema.json')),
    engines: loadJson(path.join(SCHEMA_DIR, 'engines.schema.json')),
    build: loadJson(path.join(SCHEMA_DIR, 'build.schema.json')),
  };
  const buildKeepSet = fs.existsSync(BUILD_DATA_PY)
    ? parseBuildDataKeepKeys(fs.readFileSync(BUILD_DATA_PY, 'utf8'))
    : null;

  if (SELF_TEST) {
    runSelfTest(bundle, schemas, buildKeepSet);
    return;
  }

  const report = runValidation(bundle, schemas, buildKeepSet);

  if (AS_JSON) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('=== CINDER Catalog Validation Report ===');
    console.log(`Parts: ${report.metrics.parts_count} | Cars: ${report.metrics.cars_count} | Swaps: ${report.metrics.swaps_count} | Trans Swaps: ${report.metrics.trans_swaps_count}`);
    console.log(`Coverage: engine_groups (${report.metrics.engine_groups_cars}/${report.metrics.cars_count} cars, ${report.metrics.engine_groups_swaps}/${report.metrics.swaps_count} swaps) | bay_map (${report.metrics.bay_map_count}/${report.metrics.cars_count}) | engine_specs (${report.metrics.engine_specs_cars}/${report.metrics.cars_count}, ${report.metrics.engine_specs_swaps}/${report.metrics.swaps_count}) | factory_boost (${report.metrics.factory_boost_cars} cars, ${report.metrics.factory_boost_swaps} swaps)`);
    console.log(`Hard errors: ${report.errors.length} | Warnings: ${report.warnings.length}`);

    if (report.errors.length > 0) {
      console.log('\n--- HARD ERRORS ---');
      for (const e of report.errors) {
        console.log(`  [ERROR] ${e.code}: ${e.message}`);
      }
    }
    if (report.warnings.length > 0) {
      console.log('\n--- WARNINGS ---');
      for (const w of report.warnings) {
        console.log(`  [WARN]  ${w.code}: ${w.message}`);
      }
    }
    console.log(`\nStatus: ${report.errors.length > 0 ? 'FAIL (hard errors)' : STRICT && report.warnings.length > 0 ? 'FAIL (--strict warnings)' : 'OK'}`);
  }

  if (report.errors.length > 0) process.exit(1);
  if (STRICT && report.warnings.length > 0) process.exit(2);
  process.exit(0);
}

main();
