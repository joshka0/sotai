# Layer 3 fix round 2 fence review

Reviewed product: `5773fa5a259be1377fb7e6fa55c7a3f990b8e7bd`.
Prior fence sync: `2408f574f3b2a986b40f3483b184fbfe44e11e92`.

The only covered delta is `server/db/runWrites.ts:75-78`.
`inRunWrites` reads async scope membership. It changes no user lock,
authorization queue, fence check, write guard, terminal update or recovery order.
The live-room changes use staged content transactions; they add no personal
row writer outside the existing fence. The runtime projection checks their
separate COMMIT and publication order.

Every fence model, configuration, property, mutant and bound remains unchanged.
The full pre-sync and synchronized runs must each pass both source instances
and catch all 12 mutants. Each TLC invocation keeps its private Java temp path.
These results establish finite-model and source binding evidence only.

Follow-up `df934d9fab877638cb3c9b2311f24836efd17195` changes `pool.ts`
and `runWrites.ts`. The untracked tool SELECT branch uses READ ONLY.
It cannot create a persistent personal row. Queries within an existing
personal transaction keep its client, enabled-user lock and tracked COMMIT.
No fence transition or finite bound changes. The runtime source review
records the separate NOTIFY caveat and official PostgreSQL references.

Final reviewed product head: `b5b144f71e6c8d395b883e53f7dab4c2710030b3`.
The U11 context change in `89ff559` adds no personal writer or lock.
The READ ONLY comment correction in `b5b144f` changes no transition.
