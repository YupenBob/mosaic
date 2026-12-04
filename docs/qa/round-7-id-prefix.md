# Round 7 `ADR-*` behavior IDs

Round 7's admin catalog (`qa/reports/round-7/admin/catalog.json`) numbered its
behaviors `ADR-nn` instead of continuing the round-3 `AD-nn` sequence. The merge
step in `scripts/qa/merge-catalog.mjs` keys records by id, so both families
landed in `docs/qa/behaviors.json`: 30 `ADR-*` records in total, 18 of them real
duplicates of an `AD-*` behavior and therefore double-counted in the blocked
backlog.

The 18 duplicates were removed from `docs/qa/backlog.md`. What remains:

- 12 `ADR-*` records that have no counterpart and stay as their own behavior:
  ADR-09, ADR-17, ADR-20, ADR-33, ADR-34, ADR-39, ADR-43, ADR-51, ADR-57,
  ADR-59, ADR-60 (round 7 verified these, they are `pass`), plus ADR-50.
- **ADR-50 is not a duplicate.** It is `Cleanup candidate review and execution`
  (pass, round 7) while its numbered sibling AD-50 is `Cleanup dry-run POST`
  (blocked). The two describe different behavior; do not merge or drop either.

`docs/qa/behaviors.json` is unchanged: it is generated from `qa/reports/` and
the merge script has no id-normalisation. Renumbering round 7's catalog to reuse
the `AD-*` ids would be the real fix; that is backlog work, because it changes
generated artifacts.

## Backlog: renumber round 7's catalog

Recorded 2026-12-04, deliberately not started. Only `docs/qa/backlog.md` was
curated; the catalog itself still carries the double numbering.

The work, when someone takes it:

1. Rename the 30 `ADR-*` ids in `qa/reports/round-7/admin/catalog.json` to the
   `AD-*` ids they continue — except ADR-50, which describes a different
   behavior and needs a free id of its own.
2. Re-key the `ADR-17`, `ADR-39`, `ADR-43` entries in
   `docs/qa/status-overrides.json` to their new ids, or the curated statuses are
   silently dropped by the override step.
3. Re-run `node scripts/qa/merge-catalog.mjs` and confirm the total drops from
   344 to 314 cataloged behaviors and no title conflicts appear.
4. Add a guard so a round that starts a new id prefix fails the merge instead of
   silently double-counting.
