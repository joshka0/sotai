# Page-agent response failures

Contract: a pending call owns the session generation and screen lifetime that
admitted it. After it yields, it must refuse a missing or replaced lease before
it reads a response view. A current call returns the settled current view.

Failure list, written before the fix:

- An ordinary call returns the successor session's private form.
- A secret fill returns the successor session's private form.
- Either call returns a reopened screen's form in the same session.
- Either call reports success after its screen disappears.
- A guard rejects a current call or freezes its view before settlement.
- The combined agent or WebMCP wrapper exposes a refused call's successor view.
- A secret value appears in a response, host log, or dispatched message.

The regression extends the teardown author's reproduction at the owning page
API with the real sidebar policy, root updates, session retirement and host.
It controls the interval before the existing settlement task runs. It adds no
production hook. Existing pure policy tests do not hold a page API call across
session or screen replacement. This proves the response boundary in jsdom;
it does not establish browser scheduling or deployed behavior.

## Await audit

Source: unchanged `gitlab/main` at `4fd793010d`.

| Site | Post-wait use | Can reach a successor? |
| --- | --- | --- |
| `agentSurface/pageAgent.ts:87-89`, `fillSecret` | Calls `viewNow`, which reads the current lease | Yes; fixed by checking the captured generation and lifetime before projection |
| `agentSurface/pageAgent.ts:111-113`, `call` | Calls `viewNow`, which reads the current lease | Yes; same fix |
| `agentSurface/pageAgent.ts:133`, WebMCP `execute` | Encodes the completed call result | No new state read; inherits the call's refusal |
| `agentSurface/relayClient.ts:49,63-72` | Encodes the completed call result and sends on its socket | No new session read; stopped/socket/ready-state guard precedes send |
| `root/program.tsx:71,75,78`, `releaseSession` | Uses captured generation and resource retirement state | No successor view/host read; sign-out keeps its captured generation |
| `root/program.tsx:332-342`, disposal barrier | Checks release results, then captured logout/generation | No successor view/host read; the application has withdrawn its agent before disposal waits |

`root/agentHost.ts` and `root/agentHostState.ts` have no awaits. Their
`proposedTour`, `agentCall`, `secretFilled` and `hostOf` checks define the
existing generation/lifetime equality used by the response fix.
`agentSurface/screensAgent.ts` forwards the call promise without reading state
after it settles. Its other methods and the tour methods are synchronous.
The remaining `agentSurface` awaits are test setup.

ADR 0049 requires root lease admission. ADR 0021's Foldkit addendum preserves
captured generations through asynchronous work. The stage 3 callback contract
and existing session-teardown model cover retirement; this task changes no
formal model or binding. No `decided:` tags occur in the changed function or
its called surface and host helpers. The host and write-only secret wiring
comes from `71390f0d94`; MRs !153 and !154 apply the same captured-origin rule
to stage choices and host controls.

The legacy React build has no `web/src/app/fk/agentSurface` tree. It needs no port.
