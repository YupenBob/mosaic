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
