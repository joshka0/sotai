# Runtime model checks

The design and ADR 0016 define these checks. This list precedes the mutants.
No product code or E2E tests change.

| Contract | Failure that the model must catch |
| --- | --- |
| No outbound step after Off or abort | Cursor starts send before its abort check. |
| No outbound step after Off or abort | Bedrock starts a tool after its awaited checkpoint and before checking abort. |
| No outbound step after Off or abort | A queued Cursor callback reaches the shared tool handle after abort. |
| Fixed provider and model | A later step uses the current policy instead of the admission selection. |
| At most one terminal event | A settled run emits another terminal event. |
| Every registered run emits one terminal event | Terminal persistence settles without emitting an event. |
| Policy PUT answers after its shutdown window | Neither settlement nor expiry can answer the request. |
| Successful shutdown waits for affected executions | A terminal status hides an unresolved terminal save from the shutdown snapshot. |
| Policy cache retains the newest published revision | A delayed cold read or older UPDATE reply replaces a newer cache entry. |
| A new runtime waits for old provider work | Admission starts the new provider while an old run's adapter has not returned. |
| Off fences Cursor operations outside runs | Catalog or key verification resumes after SDK loading and starts an outbound call under Off or Bedrock. |
| Provider callbacks cannot change a closed execution | A delayed text, tool, thinking, or activity callback changes progress or resets an idle timer after abort or return. |
| Admission waits for its captured drain set | Admission returns while a captured quiesced promise is still unresolved, even if registration later rejects the run. |
| Registration uses the admitted policy revision | A runtime-name comparison accepts an admission from an older revision after policy changes. |
| Registration checks the current registry | A current-revision admission is accepted while a different-runtime adapter has not returned. |
| A held terminal save cannot close admission | The captured adapters have returned, but admission still requires their terminal settlement. |
| A terminal timeout settles exactly once | A timed-out save emits its event but leaves the done promise unresolved. |
| A terminal timeout removes the registry entry | A timed-out save settles but leaves the run in the registry. |
| A timed-out run starts no step | Timeout handling revives the signal and a queued tool callback starts. |
| A timed-out run publishes no progress | A late provider callback changes text, tool, thinking, or activity state after timeout. |
| A captured failed save cannot yield shutdown success | Shutdown accepts a resolved done promise without checking its storage failure. |

The last row includes a non-timeout terminal error. At `51d1b17`,
`finishError` catches that rejection and settles without `storageFailed`. The model must
retain the write outcome separately from the source's flag. A resolved
done promise alone does not establish that the terminal row was stored.

Fix `e169d87` handles that rejection and requires a confirmed row update.
The model must also reject shutdown success after an UPDATE matches no row.
Separate mutants must restore each former failure before source sync advances.

Round 6 separates provider quiescence from settlement. The first three changed
rows now name the promises used by source. Provider overlap remains forbidden.
The six added rows precede their model changes and mutants.

Cold reads and concurrent updates require separate stored and cached values.
An asynchronous terminal save requires separate status, terminal event, and
resolved-done state. Mutants exercise abstract runtime steps without product
hooks. Their result does not prove the SDK's internal scheduling or database IO.
