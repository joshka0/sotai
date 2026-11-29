# Session teardown binding after the gate RED fixes

Topic: `effect-folio-foldkit-frontend`

Reviewed product HEAD: `020a8b6504b75dabfadd6f716661df03efe37eea`.
Previous binding: `30f0b8ac182c1cfdb39e9c34845811971af91546`.
Product fixes: `4e5d2bb4` (Settings focus) and `8f7a3b31` (language choice).
The reviewed HEAD also includes the test-harness commit `020a8b65`.

## Result

All four drifted product files are reviewed below. No change was found to
violate a modeled retirement property. All 45 source anchors remain at the
same lines, and all 31 files containing those anchors match the previous
reviewed product byte for byte. `gate-reds-binding-audit.json` records the
anchor comparison. No binding remains TODO.

The source-sync marker advances to the reviewed HEAD. The five models,
bounds, fairness assumptions, 27 invariants, four temporal properties, ten
witnesses, and 42 mutants are unchanged. All product coverage and approved
test exclusions remain. The source review does not establish that either
browser failure is fixed; independent runtime acceptance must establish that.

## Four changed files

| Product file | Source change and review | Existing binding and obligation |
|---|---|---|
| `web/src/app/auth/UserMenu.tsx` | Owns a button ref at line 43, passes it to the menu, and focuses it when Settings closes at line 263. The callback closes local state and uses the same component's ref. | `ISLAND_WITHDRAW_AND_RELEASE_SITE`; the menu and dialog remain in the private island. No new request, timer, subscription, or global owner. |
| `web/src/app/ui/Menu.tsx` | Accepts the provided trigger ref at line 62; attaches it to the same trigger button at line 134. Existing portal and event cleanup remain. | `PrivateIslandsAreCurrent`; the ref does not select a button in a replacement island or create another React root. Focus position itself is not modeled. |
| `web/src/app/fk/root/program.tsx` | Captures a language revision for each new pending auth-read sequence at line 105. Reconciliation at line 79 also requires a settled matching sequence. | `CALLBACK_GENERATION_GUARD_SITE`, `SESSION_TRANSITION_SITE`, and the existing root call graph. The observer's generation, sequence, phase, and current-session checks remain before reconciliation. |
| `web/src/i18n/index.ts` | Captures the original session before a language choice at line 100; checks it after language switching and profile persistence. Tracks local choice and read revisions. | `CALLBACK_GENERATION_GUARD_SITE` and `GENERATION_CAPTURE_SITE`; a retired authenticated choice cannot start a new profile write or clear a newer choice after its awaited write. The profile request still uses the guarded API transport. |

## Settings lifetime

`Sidebar.tsx:498` renders `UserMenu` in the existing private subtree.
`SettingsDialog.tsx:57` passes its close callback to the existing modal.
`UserMenu.tsx:263` changes only local dialog state and focuses the trigger
through the ref owned by that `UserMenu` instance. `Menu.tsx:134` attaches
that ref to the trigger button. It does not find a global element by name.

`ReactIsland.tsx:195` retains the generation-keyed query provider. Retirement
withdraws that private content through the existing bridge. A replacement
private lifetime receives a new subtree and new ref. The added callback does
not retain a handle to a replacement trigger. The change does not alter
island release, deferred widget roots, query-client disposal, or the next
principal's admission barrier.

This review maps ownership to `PrivateIslandsAreCurrent`. It does not model
browser focus, modal focus traps, or the exact Escape/click behavior.

## Profile observer and language choice

`program.tsx:69` still receives the observer's captured generation and
sequence. Lines 71 through 74 reject a different generation or sequence,
a phase other than authenticated or guest, and a retired authenticated stamp.
The private-route check remains before language reconciliation.

The new `languageReadSequence` and `languageReadRevision` belong to one root
instance. `record` captures the revision when an auth read becomes pending
with a new sequence. Both initialization and update call `record` before
returning their command batch. The observer applies a profile language only
when that read is settled and its sequence matches the captured sequence.

The new capture is synchronous. It introduces no wait before retirement,
cache clearing, client creation, island reservation, or session installation.
Those steps remain in their original order at `program.tsx:109` through 125.
The root disposal, previous-root barrier, release, and sign-out paths are
unchanged apart from line movement within this unanchored caller file.

`setUiLanguage` has one production caller, the private Settings dialog at
line 88. It captures a session before its first wait. After
`i18next.changeLanguage`, `isCurrentSession(session)` prevents an old
session's continuation from starting a profile write. The API call follows
that check without an intervening wait and captures the current stamp in
`request`. After the write, both choice-object identity and the captured
session must still match before clearing the pending choice or advancing
its revision. A failed write keeps the local choice.

`reconcileLanguageFromProfile` has one production caller, the guarded root
observer. It rejects a stale language revision. A pending local choice can
block a different profile language while its original session remains
current. A later session clears the old choice when it reconciles a current
profile. The choice record contains a UI language and session stamp, not
private page or query data. It is not one of the six private module caches
in `VolatileCaches`.

The session checks instantiate the existing delayed-callback rule. The
language revision orders reads and choices within one session; that separate
ordering and i18next completion behavior are not modeled here. No assertion
about focus or language-write ordering was added to make this rebind pass.

## Gate and limits

The initial standalone source-sync check returned 2 for these four product
paths. The receipt preserves that exact log. It was not a new failing TLC
run. The final full gate is recorded under `receipts/gate-reds/`.

The source guard compares tracked, staged, and untracked product paths with
the reviewed commit. It checks representative anchor presence, not the
semantic mapping. The bounded TLC result is separate from browser, server,
container, build, and typecheck evidence. This task changed no product or
test file and ran no product acceptance test. Earlier exclusions for
memory-only recovery, widget Reload ordering, storage contents, and DOM
behavior still apply. No modeled property or assumption was weakened.
