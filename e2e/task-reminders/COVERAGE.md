# Failure row map

28 failure rows; 54 acceptance checks. Fixture controls have separate counts.

| Row | Named checks |
| --- | --- |
| E01 | `E01.open`, `E01.missing-state` |
| E02 | `E02.boundary` |
| E03 | `E03.done-case`, `E03.done-spaces`, `E03.closed-case`, `E03.closed-spaces`, `E03.cancelled-case`, `E03.cancelled-spaces` |
| E04 | `E04.yesterday`, `E04.tomorrow` |
| E05 | `E05.local-today`, `E05.local-tomorrow` |
| E06 | `E06.unreadable`, `E06.disabled`, `E06.system`, `E06.missing` |
| E07 | `E07.person-properties` |
| E08 | `E08.trash`, `E08.non-document` |
| E09 | `E09.text`, `E09.empty`, `E09.number` |
| O01 | `O01.repeat` |
| O02 | `O02.concurrent-scans` |
| O03 | `O03.re-date` |
| O04 | `O04.disabled` |
| W01 | `W01.finished`, `W01.unassigned`, `W01.unreadable`, `W01.re-dated` |
| W02 | `W02.5xx`, `W02.timeout`, `W02.missing`, `W02.retry` |
| W03 | `W03.no-chat` |
| W04 | `W04.delivered` |
| W05 | `W05.concurrent-workers` |
| W06 | `W06.crash` |
| W11 | `W11.before-send`, `W11.late-result` |
| W07 | `W07.midnight` |
| W12 | `W12.expiry-delivered`, `W12.stale-delivered`, `W12.expiry-no_chat`, `W12.stale-no_chat`, `W12.expiry-dropped`, `W12.stale-dropped` |
| W13 | `W13.late-response` |
| W08 | `W08.event-token` |
| W09 | `W09.mcp` |
| W10 | `W10.logs` |
| C01 | `C01.unknown-zone` |
| C02 | `C02.empty-states` |
