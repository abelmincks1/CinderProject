# Branch 05 — Owner foundation decisions

Recorded 2026-12-21. Baseline `33f79f2`. Design approval only; no implementation.

| ID | Decision | Status | Owner notes |
|---|---|---|---|
| 05-D01 | Fully theoretical physical model | Approved | None |
| 05-D02 | Simple profiles with detailed internal math | Approved | Simple profiles , with respectable shared specs. |
| 05-D03 | Mass flow internally, standardized CFM displayed | Approved | None |
| 05-D04 | Defer decision | Deferred | None |
| 05-D05 | Allow overload with warnings and wear | Approved | None |
| 05-D06 | Reset between sessions | Approved | None |

## Implementation constraints
- Factory power is a validation reference, not a power anchor. Existing benchmark fixtures are retained.
- No global power scaling change while 05-D04 is deferred.
- Session boundaries, initial temperatures, and detailed wear rules require further review.
- Existing API compatibility and catalog IDs are retained as planning goals.
- These decisions supersede conflicting proposals in BRANCH-05-PLAN.md.
