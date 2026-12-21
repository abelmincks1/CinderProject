# backup_misc

Old versions, superseded docs, logs and one-off scripts. Kept for history and rollback. Nothing here is live code, and Graphify ignores this whole folder.

| Folder | Contents |
|---|---|
| `engine-history/` | Shared engine and durability modules before v0.4.6 (`cinder-engine.v0*-previous.js`, `cinder-durability.v0*-previous.js`). Regression tests and calibration scripts load these from here. |
| `lab-history/` | Induction lab pages v0.4.3 and v0.4.4. The current lab is `Cinder-Induction-Lab-v0.4.6.html` in the project root. |
| `docs-history/` | Superseded durability concept docs v01 and v02 with their printouts, the old `archive/` (trial script, now pointing at the root engine), and logs. |

To roll back a module, copy it over `engine/cinder-engine.js` (or the matching file) and re-run `node engine/test.js`.
