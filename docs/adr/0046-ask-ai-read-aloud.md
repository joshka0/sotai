# 0046: Read aloud in Ask AI

Date: 2026-11-12. Status: accepted (first version); the server voice is decided in principle and designed later.
Topic: `effect-folio-assistant-tts`. Builds on ADR 0016, 0030 (agent runtime), 0033.

## Context

There is a request to read Ask AI answers aloud. A read-only check on 2026-11-12 of both builds and of the vendors'
own documents found:

- Both builds render the chat with the same React code. On `main` the signed-in panel and the public Ask AI panel
  are React islands inside the Foldkit shell. The server, the contracts and the migrations of the assistant are the
  same on both builds.
- A saved answer is one Markdown string (`AssistantMessage.content` in `shared/assistant.ts`). It carries no
  language and no list of sources. The model is told to answer in the language of the question, so the client does
  not know the language of an answer.
- The signed-in panel shows an action row under each finished answer (`AssistantAnswerActions` in
  `web/src/app/assistant/AssistantFeedback.tsx`: Copy and two thumbs), built from the shared kit
  `web/src/app/ui/Chat.tsx`. The row is hidden while a run is active. The public panel
  (`web/src/app/public/PublicAskPanel.tsx`) has no action row.
- An answer streams as NDJSON over `fetch`; the streaming text has `aria-live="off"`.
- No speech or audio answer code exists. The app sends no Content-Security-Policy or Permissions-Policy that would
  block speech or audio.
- The public demo disables the assistant completely (`assertNotDemo`). The demo's numeric caps cover `/mcp` only.
- Signed-in runs have no rate limit and no budget; public runs have per-address and per-space limits kept in memory
  per process. `ai_runs` has no column for characters or cost.
- The interface has 12 languages (`UI_LANGUAGES`: uk, en, es, fr, de, pt, it, zh, ja, ru, sv, et; default uk).

Vendor facts, read on 2026-11-12, all date-sensitive:

- Browser `speechSynthesis` is widely supported, except in Android WebView. On Android `pause()` ends the utterance.
  Chrome can stop a long utterance after about 15 seconds. A voice with `localService: false` is a remote service.
- System voices: Windows lists no Ukrainian and no Estonian voice; macOS and iOS list Ukrainian and Swedish but no
  Estonian. These are the vendors' lists, not a device test.
- Amazon Polly has Swedish but no Ukrainian or Estonian. Amazon Bedrock offers no read-aloud model. OpenAI's three
  speech models shut down on 2027-01-06.
- Hosted services that cover uk, et and sv exist (Azure Speech, Google Chirp 3 HD, ElevenLabs v3); each receives the
  answer text.
- Piper has a voice for each of the 12 interface languages (five for uk, three for sv, one for et). Its engine is
  GPL-3.0; each voice has its own terms (read so far: et `news` CC-BY, uk `ukrainian_tts` CC0, sv `nst` CC0).
- The Phonon models that the `ptts` crate runs do not fit: Phonon 31M speaks English only, and the multilingual
  Phonon 40M is CC BY-NC 4.0 and has no uk, et or sv.

## Options

**Where the voice comes from.**
1. Device voices: browser `speechSynthesis` with local voices only. No server work, no cost, and the answer text
   stays in the browser. Coverage depends on the device.
2. A hosted speech service through the server. Even quality and full language coverage; the answer text, which
   holds wiki content, goes to the provider, and each answer costs money.
3. A self-hosted engine beside the server. Full language coverage and no text leaves the instance; it costs CPU and
   operation.
4. A per-user choice between a device voice and a server voice. Only meaningful once a server voice exists.

**When it speaks.** 1. Only a finished answer, on a click. 2. While the answer streams, sentence by sentence.
3. Automatically when an answer completes.

## Choice

Owner decisions, 2026-11-12.

- **First version: device voices** (option 1), speaking a finished answer on a click.
- **The Listen button goes on both builds**, in the signed-in chat and in the public Ask AI panel. The chat is React
  on both builds, so this is new React UI on the legacy React build and in the React islands of `main`: an owner exception
  to "Do not add new React UI", for this feature only. A change to `web/src/app/ui/Chat.tsx` is shared code and
  lands on both builds.
- **A server voice comes later and is self-hosted Piper, run as a separate service.** The GPL-3.0 engine is not
  linked into the MIT server and not shipped inside the server image. No hosted speech service is used. Before that
  work starts: measure CPU time and memory per answer on the cluster, and listen to the single Estonian voice. The
  server voice gets its own ADR.

First version, in detail:

- **Control.** One Listen/Stop toggle in the answer action row, beside Copy. The public panel gets an action row
  that holds this toggle. No pause, because Android turns a pause into a stop.
- **What is spoken.** The answer as plain text: no Markdown marks, code blocks, tables, link targets, tool steps or
  reasoning. A pure helper produces the text and splits it into sentences; one utterance per sentence also avoids
  Chrome's stop on long utterances.
- **Voice.** Only voices with `localService === true`. The language is the interface language in the signed-in
  panel and the site language (`site.lang`) on a public site. When the device has no local voice for that language,
  or no `speechSynthesis`, the button is absent.
- **Speed.** A speed setting kept on the device (`localStorage`), as theme and width are.
- **Stops.** Speech stops on a second click, when another answer starts to speak, on panel close, Escape, a new
  question, a route change and page hide.
- **Nothing plays without a click.** No automatic reading; the streaming region keeps `aria-live="off"`. The toggle
  has an accessible name and a pressed state.
- **Strings** for Listen and Stop in the chat bundle of every interface language.
- **No server change**: no route, no migration, no contract change, no provider, so no cost limit and no demo cap
  is needed. The demo has no answers to read.

## Consequences

- A reader on Windows with the Ukrainian interface, and every reader with the Estonian interface on Windows, macOS
  or iOS, most likely sees no Listen button until the server voice exists. The first version does not explain the
  missing button.
- An answer in another language than the interface is read with the wrong voice. Known limit of the first version;
  a language field on the answer would remove it and is a contract change for later.
- The voice differs by device; the feature cannot promise one quality.
- Kernel and proofs: none. The feature decides nothing about access and adds no concurrent protocol.
- Verification needs real browsers on Windows, macOS, iOS and Android (AGENTS.md rule 6): voices, the click rule,
  long answers and late-loading voice lists are not testable in jsdom.
- An independent author writes the cases of the failure list first; the React build first, then `main`.
- The later Piper service needs, at least: a speech route beside the message routes in `server/assistant/`, limits
  per user and per space, a usage record (a forward migration), an instance setting that starts off, a refusal in
  the demo, a queue with a bound on parallel requests, and a licence check of every voice that ships.
- `docs/LIMITATIONS.md` still names only Cursor as the assistant's provider. That is a separate docs fix.

## Failure list (first version)

The feature fails when:

| Id | Case |
|---|---|
| T01 | Listen shows during a run, or on a partial answer that is not saved |
| T02 | Speech includes Markdown marks, code, link targets, tool steps or reasoning |
| T03 | A second click does not stop, or the toggle stays pressed after the speech ends |
| T04 | Two answers speak at once |
| T05 | Speech continues after panel close, Escape, a new question, a route change or page hide |
| T06 | A voice with `localService` false is used |
| T07 | The button shows without a local voice for the language, or without `speechSynthesis` |
| T08 | A long answer stops before its end in Chrome |
| T09 | The speed setting is lost on reload, or is not applied |
| T10 | Anything is spoken without a click |
| T11 | Listen causes a network request that carries answer text |
| T12 | The public panel has no Listen for an anonymous visitor, or ignores the site language |
| T13 | A label is missing in one of `UI_LANGUAGES` |
| T14 | Voices that load late never make the button appear |
| T15 | The toggle has no accessible name or state, or the live region starts to announce the stream |
| T16 | The two builds behave differently |

T06, T07, T08, T10 and T14 are checked in real browsers.

## Open

- Device test of the system voices for uk, et and sv on Windows, macOS, iOS and Android.
- Before the server voice: CPU time and memory of Piper per 1,200-character answer on the cluster; a listening
  check of the Estonian voice and the Ukrainian voices; the terms of the remaining voices.
