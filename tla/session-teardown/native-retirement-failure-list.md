# Native retirement failure contract

Source: `a653d32706c44b1891455b34b050d1c0f9906e54`.
This list precedes the model edit. It is the contract for the added witnesses and mutants.
No binding or source acceptance is claimed before the separate Claude review.

- Accepted board work disappears before commit, handoff or selected discard.
- Stored-page retention hides a nonempty board-work registry.
- A board owner unregisters before its room-close request finishes.
- Admission skips board work, room closure or a failed storage barrier.
- Discard clears an unselected board's pending work.
- Discard counts as successful durable retention.
- Recovery sends retry before offline closures finish.
- Recovery sends retry before dirty writes finish.
- Recovery sends retry before persistence closures finish.
- A delayed recovery completion changes a successor generation.
- A queued recovery retry targets a successor generation.
- A widget-only failure keeps uncertainty after successful storage retention.
- Import starts a send after its captured generation retires.
- Import starts its body read after retirement at the fetch await.
- Import publishes a queued result after generation replacement.
- Release treats import cancellation as settlement before its fetch/body wait ends.

Reachability witnesses must cover retained board failure despite stored-page retention, selected discard with another owner retained,
completion of all three recovery waits, a stale recovery completion, and a queued import result after replacement.


## Cross-family review 1 failure contract

This section precedes the F1-F6 revision of `b2589017`.

- A closure wait reports completion while the captured real board state is still open, even if the join record is present (F1).
- A dirty-write wait reports completion while a real write is pending or failed (F1).
- A persistence wait reports completion while physical close or document disposal is unresolved (F1).
- Recovery completion or queued retry applies after the recovery kind changes from volatile to reload, within the same generation and failed phase (F2).
- A failed board cannot be retried and released inside the same physical release attempt when stored pages cause the second closure pass (F3).
- Uncertainty cannot arise during stored-page sync before retention, or cannot coexist with a failed persistence close (F4).
- A selected discard starts persistence retry before offline closure and dirty-write joins succeed (F5).
- A stored-page-only selection cannot finish without closure waits, or a mixed stored/board selection skips those waits (F6).

Add guard-only mutants that keep each join record but bypass its real completion guard.
Add recovery-kind mutants for both callback completion and queued retry consumption.
Add reachability witnesses for same-attempt board recovery, uncertain failed close, page-only discard and mixed discard.
Preserve all original model contracts and the combined two-board/native-import bounds.

A failed board persistence close must itself supply a stored-page snapshot for the same-attempt retry pass, without requiring an unrelated stored page. A snapshot already acknowledged by confirmed sync or explicit discard must not reappear as new unconfirmed work. Source: `web/src/app/offline/ydocPersistence.ts:78-93`, `:345-350`.


## Cross-family review 2 failure contract

F7: a mutant that changes only the close effect in `DiscardStart` must be caught without a fault-selected error record.
Derive both observation fields from the actual old and next close values.
An ordinary user retry during discard can legally start close early; do not reject that path with a pure state predicate.
No bound, property, witness or mutant inventory changes for this correction.

## Captured release outcome correction

This section precedes the correction of the positive counterexample at `39511ec1`.
The parent authorizes the proposed correction, with the same small configuration bounds.

- A later discard dirty retry changes the result of an already settled storage wait.
- A later persistence retry changes the result of an already settled persistence wait.
- The second closure pass keeps an obsolete first-pass result instead of replacing it.
- Delayed observation changes a thrown storage error into a widget error.
- An observer timeout clears results while the same physical release still runs.
- A new physical retry reuses the previous attempt's results or error.
- Error classification skips the source's live volatile-page checks.

Preserve every existing invariant, temporal property, witness and mutant expectation.
The parent arranges fresh cross-family review. Source binding remains unchanged.

## Cross-family review at c9fc887604

This section precedes the review corrections.

- Accepted gesture work disappears on conflict without a user-visible conflict report.
- A reported conflict cannot reach the board accounting model.
- A rejected discard barrier prevents another discard in the same failed recovery.
- The second discard reuses the first discard's join observations or skips its own barrier before retry.

Keep every existing property, bound, fairness assumption, witness and mutant.
Add a reported-conflict witness and a no-report mutant against `BoardWorkAccounted`.
Add a second-discard witness and a second-barrier mutant against `RecoveryRetryJoinsClosures`.
Model at most two discards per failure; physical release retries remain unbounded cycles.
