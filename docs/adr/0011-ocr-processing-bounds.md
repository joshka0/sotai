# 0011: Bound OCR processing and disclosure

Date: 2026-10-25. Status: accepted. Topic: `effect-folio-ocr`.

## Context

The independent review found unbounded retries, inherited secrets, missing
child resource limits, public OCR previews and unbounded MCP output. The
coordinator requested all eight fixes in [OCR-REVIEW.md](../OCR-REVIEW.md).
The acceptance contract permits 90 seconds for a job. Production runs in the
Linux image. The source gate runs on macOS.

## Options

- Retry every error forever. Rejected: one unavailable asset can block work.
- Retry transient errors within a fixed attempt and time budget. Chosen.
- Add a macOS memory watchdog. The coordinator rejected this extra path.
- Enforce memory in Linux, and CPU time and file size on both platforms.
  Chosen by the coordinator.
- Publish OCR in previews and return all text through MCP. Rejected by the
  coordinator. Search still uses the full text.

## Choice

A job has at most three claims. Its 80-second deadline starts at the first
claim and includes retries. Each parser command has a 20-second wall limit.
A timeout or temporary storage failure can retry within the remaining budget.
An invalid, encrypted or over-cap PDF fails without a retry. An unavailable
asset or repeated publication failure ends as failed after the bounded claims.
Public failure messages do not contain operating-system paths or exceptions.

The fixed child launcher sets CPU time to 20 seconds and file size to
131,072 shell blocks. Linux also limits address space to 524,288 KiB.
The pod memory limit is the outer bound. macOS rejects address-space limits;
only the CPU-time and file-size limits apply there. Children receive PATH,
LC_ALL, OMP_THREAD_LIMIT and, when set, TESSDATA_PREFIX. They receive no
server credentials.

Recovery runs at startup, after a storage failure, and every 60 seconds.
Idle polling claims pending work without a full-table sweep. Startup removes
scratch directories whose process is dead, or whose token belongs to an
earlier instance of its own reused PID. It preserves the current token, other
live owners and unknown directory names. New names include a PID and a random
process-instance token.

Non-document public and shared previews retain their generic descriptions.
MCP returns at most 32,768 UTF-16 units of OCR text, without a split surrogate
pair. `ocrTruncated` states whether text was omitted. The result includes the
content-is-data note. This bounded response refines the original gate
contract's full-text wording at the coordinator's request. The complete
stored text remains available to search.

## Consequences

The page cap is a maximum, not a promise to finish that many pages. A complex
PDF below the cap can exceed a processing limit. Terminal failures do not
restart on every sweep. A new blob gets a new job. A database outage can delay
recording an outcome until storage returns. These limits do not change the
original PDF, its revision, or the page authorization checks.
