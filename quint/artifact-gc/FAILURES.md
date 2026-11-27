# Artifact lifecycle failure list

This packet tests product written by another author. Product files stay unchanged except temporary, restored plants.

- A committed content or history reference has no blob.
- Two transactions remove the final references, each sees the other's uncommitted reference, and both leave the blob.
- GC uses a statement snapshot taken before a writer commits instead of a new READ COMMITTED statement after its lock.
- GC ignores history and deletes a blob still owned by a version. The real FK must refuse this deletion.
- An upsert releases its blob lock before the reference commits.
- A copy or version write loses its source while it adds the reference.
- Restore creates a new page id but leaves old history for the owner FK to cascade away.
- Restore loses revision identities, timestamps, properties, or historical hashes.
- Trash or space trash removes bytes that its content or history still owns.
- Purge, content delete, space cascade, or history rewrite leaves bytes after its final reference.
- Rollback leaves bytes or changes committed references.
- An ordinary write of an artifact page (its reference unchanged; the collector still fires on the UPDATE) and a
  same-byte replace of that page deadlock: the replace holds the blob from its upsert and waits for the page row while
  the write's collector waits for the blob (reproduced on main 2026-11-17, jos-artifact-deadlock-sfq; fixed by the
  page-then-blob order of ADR 0045). The model must reach this cycle with the old order and not with the new one.
- A lock wait never settles. Progress requires fair scheduling and eventual commit, rollback, or database cancellation.
- A model witness never reaches its failing property.
- A plant edits source but the replay executes an older build.
- A plant fails from tooling rather than a state difference or an expected database constraint refusal.

The authorization queue serializes structural operations in the application. The SQL concurrency model deliberately tests
its storage boundary with independent transactions; this is not evidence of a reachable public-route race.
No production bug is alleged. A suspected product defect needs a main-branch reproduction before adding a bug model.

Second-review checks (from the independent review):

- A writer retains the immediate FK KEY SHARE lock until its transaction ends.
- Removing the upsert lock lets GC finish before Link; the replay must report WriterGuardMismatch before Link waits.
- WriterGuardMismatch must clean up both transactions without reaching the plant process timeout.
- Restore and rewrite contend on the old identity; the restore keeps all versions committed before its row lock.
- Readiness must wait for TCP SQL on the final database server, not the image init socket.
