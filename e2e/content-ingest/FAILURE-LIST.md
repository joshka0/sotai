# Content ingest failure-list mapping

Source: [independent failure list](../../docs/design/content-ingest-FAILURE-LIST.md).
The selected checks cover layers 1, 3 and 4. `--only <failure-id>` selects all mapped variants.
A mapped row can contain further subcases. The limits below prevent a full-row acceptance claim.

| Failure id | Primary test and variant count | Coverage |
|---|---|---|
| A01 | `import.A01` (1) | Selected runtime behavior |
| A02 | `import.A02` (2) | Selected runtime behavior |
| A03 | `import.A03` (1) | Selected runtime behavior |
| A04 | `A04` (1) | Selected runtime behavior |
| A05 | `A05` (1) | Selected runtime behavior |
| A06 | `A06` (1) | Selected runtime behavior |
| A07 | `A07.offline` (3) | Selected runtime behavior |
| A08 | None | Not automated in this gate |
| A09 | None | Not automated in this gate |
| A10 | None | Layer 2 OAuth transport |
| A11 | None | Layer 2 MCP authentication |
| A12 | `A12` (1) | Selected runtime behavior |
| A13 | None | Not automated in this gate |
| A14 | None | Layer 2 Ask tool policy |
| A15 | `I13` (2) | Selected runtime behavior |
| A16 | `I22` (1) | Selected runtime behavior |
| A17 | None | Not automated in this gate |
| A18 | `A18` (1) | Selected runtime behavior |
| A19 | `A18` (1) | Selected runtime behavior |
| A20 | `U13` (1) | Selected runtime behavior |
| A21 | `A21` (3) | Selected runtime behavior |
| A22 | None | Not automated in this gate |
| A23 | `A18` (1) | Selected runtime behavior |
| A24 | `I13` (1) | Selected runtime behavior |
| U01 | `U01` (1) | Selected runtime behavior |
| U02 | `U01` (1) | Selected runtime behavior |
| U03 | None | Not automated in this gate |
| U04 | `U04.empty` (4) | Selected runtime behavior |
| U05 | `U04.empty` (4) | Selected runtime behavior |
| U06 | None | Not automated in this gate |
| U07 | None | Not automated in this gate |
| U08 | `U04.empty` (4) | Selected runtime behavior |
| U09 | None | Not automated in this gate |
| U10 | `U10` (1) | Selected runtime behavior |
| U11 | `U10` (1) | Selected runtime behavior |
| U12 | None | Not automated in this gate |
| U13 | `U13` (1) | Selected runtime behavior |
| U14 | `U13` (1) | Selected runtime behavior |
| U15 | `U15` (1) | Selected runtime behavior |
| U16 | None | Not automated in this gate |
| U17 | None | Not automated in this gate |
| U18 | None | Not automated in this gate |
| U19 | `U13` (1) | Selected runtime behavior |
| U20 | `A21` (2) | Selected runtime behavior |
| U21 | `A21` (1) | Selected runtime behavior |
| U22 | None | Not automated in this gate |
| U23 | `U15` (1) | Selected runtime behavior |
| U24 | None | Not automated in this gate |
| U25 | None | Not automated in this gate |
| U26 | None | D5 defers durable quotas |
| E01 | `E01.text` (4) | Selected runtime behavior |
| E02 | `E02` (1) | Selected runtime behavior |
| E03 | `E03.reading-paste` (1) | Selected runtime behavior |
| E04 | `E03.reading-paste` (1) | Selected runtime behavior |
| E05 | `E05.Live-edit.drop` (4) | Selected runtime behavior |
| E06 | `E08.markdown` (3) | Selected runtime behavior |
| E07 | `E05.Live-edit.drop` (4) | Selected runtime behavior |
| E08 | `E05.Live-edit.drop` (7) | Selected runtime behavior |
| E09 | `E09` (1) | Selected runtime behavior |
| E10 | `E09` (1) | Selected runtime behavior |
| E11 | `E09` (1) | Selected runtime behavior |
| E12 | `E12.cancel` (3) | Selected runtime behavior |
| E13 | `E13.replace` (1) | Selected runtime behavior |
| E14 | `E12.cancel` (3) | Selected runtime behavior |
| E15 | `E13.revoke` (1) | Selected runtime behavior |
| E16 | `E12.cancel` (5) | Selected runtime behavior |
| E17 | `E17` (1) | Selected runtime behavior |
| E18 | `E17` (1) | Selected runtime behavior |
| E19 | `E17` (1) | Selected runtime behavior |
| E20 | `E20` (1) | Selected runtime behavior |
| E21 | None | Not automated in this gate |
| E22 | `E09` (1) | Selected runtime behavior |
| E23 | `E01.text` (8) | Selected runtime behavior |
| E24 | `E17` (1) | Selected runtime behavior |
| E25 | `E05.Live-edit.drop` (4) | Selected runtime behavior |
| M01 | None | Layer 2: separate MCP gate |
| M02 | None | Layer 2: separate MCP gate |
| M03 | None | Layer 2: separate MCP gate |
| M04 | None | Layer 2: separate MCP gate |
| M05 | None | Layer 2: separate MCP gate |
| M06 | None | Layer 2: separate MCP gate |
| M07 | None | Layer 2: separate MCP gate |
| M08 | None | Layer 2: separate MCP gate |
| M09 | None | Layer 2: separate MCP gate |
| M10 | None | Layer 2: separate MCP gate |
| M11 | None | Layer 2: separate MCP gate |
| M12 | None | Layer 2: separate MCP gate |
| M13 | None | Layer 2: separate MCP gate |
| M14 | None | Layer 2: separate MCP gate |
| M15 | None | Layer 2: separate MCP gate |
| I01 | `I01` (1) | Selected runtime behavior |
| I02 | `I02.folder` (2) | Selected runtime behavior |
| I03 | `I03.folder.parent` (14) | Selected runtime behavior |
| I04 | `I04` (1) | Selected runtime behavior |
| I05 | `I05.duplicate` (7) | Selected runtime behavior |
| I06 | `I05.duplicate` (9) | Selected runtime behavior |
| I07 | `I07.ratio` (5) | Selected runtime behavior |
| I08 | `I07.ratio` (6) | Selected runtime behavior |
| I09 | `I09.corrupt` (5) | Selected runtime behavior |
| I10 | `I03.folder.parent` (14) | Selected runtime behavior |
| I11 | `I11.size` (3) | Selected runtime behavior |
| I12 | `J05` (1) | Selected runtime behavior |
| I13 | `I13` (1) | Selected runtime behavior |
| I14 | `I13` (1) | Selected runtime behavior |
| I15 | `I08.nested` (2) | Selected runtime behavior |
| I16 | `I16` (3) | Selected runtime behavior |
| I17 | `I16` (1) | Selected runtime behavior |
| I18 | `I16` (3) | Selected runtime behavior |
| I19 | `I19` (1) | Selected runtime behavior |
| I20 | `I20.tag` (4) | Selected runtime behavior |
| I21 | `I20.tag` (5) | Selected runtime behavior |
| I22 | `I22` (1) | Selected runtime behavior |
| I23 | `I01` (2) | Selected runtime behavior |
| I24 | `I26` (1) | Selected runtime behavior |
| I25 | `I01` (2) | Selected runtime behavior |
| I26 | `I26` (1) | Selected runtime behavior |
| I27 | `I26` (1) | Selected runtime behavior |
| I28 | `I26` (1) | Selected runtime behavior |
| I29 | `I26` (1) | Selected runtime behavior |
| I30 | `I25` (1) | Selected runtime behavior |
| I31 | `I25` (2) | Selected runtime behavior |
| I32 | `I31.data` (3) | Selected runtime behavior |
| I33 | `I01` (2) | Selected runtime behavior |
| I34 | `U04.empty` (4) | Selected runtime behavior |
| I35 | `I01` (1) | Selected runtime behavior |
| I36 | `I16.limit` (1) | Selected runtime behavior |
| J01 | `I03.folder.parent` (27) | Selected runtime behavior |
| J02 | `I16.invalid` (6) | Selected runtime behavior |
| J03 | `I32` (2) | Selected runtime behavior |
| J04 | `J04` (1) | Selected runtime behavior |
| J05 | `J05` (1) | Selected runtime behavior |
| J06 | `J06` (1) | Selected runtime behavior |
| J07 | `J06` (1) | Selected runtime behavior |
| J08 | `I19` (2) | Selected runtime behavior |
| J09 | None | Not automated in this gate |
| J10 | None | Not automated in this gate |
| J11 | None | Not automated in this gate |
| J12 | None | Not automated in this gate |
| J13 | None | Not automated in this gate |
| J14 | None | Not automated in this gate |
| J15 | None | Not automated in this gate |
| J16 | `A18` (2) | Selected runtime behavior |
| J17 | `J16.browser` (1) | Selected runtime behavior |
| J18 | `J05` (1) | Selected runtime behavior |
| J19 | `I09.corrupt` (6) | Selected runtime behavior |
| J20 | `I16.invalid` (2) | Selected runtime behavior |
| R01 | None | Not automated in this gate |
| R02 | None | Layer 5 Confluence regression |
| R03 | `I13` (1) | Selected runtime behavior |
| R04 | `I01` (1) | Selected runtime behavior |
| R05 | `A21` (2) | Selected runtime behavior |
| R06 | None | Not automated in this gate |
| R07 | `E09` (3) | Selected runtime behavior |
| R08 | `I01` (5) | Selected runtime behavior |
| R09 | None | Not automated in this gate |
| R10 | None | Not automated in this gate |

## Coverage limits

- The matrix maps selected behaviors, not every clause of a broad failure row.
- `A01` covers anonymous import; disabled and expired actors need separate credential checks.
- `A19` checks report access without page access; it does not grant imported pages to an admin.
- `A23` checks the report projection. Full audit and tracing disclosure needs separate review.
- `E03` supplies a Reading file clipboard item. Search, comments and dialogs need input-preservation regression checks.
- `E04` does not establish operating-system clipboard support.
- `E07` and `E25` cover one file-plus-HTML image. `E08` also covers Markdown, spreadsheet and rich HTML paste precedence.
- `E09` and `E11` use two Yjs peers. The second peer types; simultaneous uploads from both peers are not exercised.
- `E10` checks selection order after held uploads; forced reverse response order is not exercised.
- `E12` covers cancellation, navigation and deletion of an end anchor. `E13` also covers full replacement; restore remains separate.
- `E18` checks offline refusal. IndexedDB byte retention and reconnect queues need separate checks.
- `E19` remains partial: distinct text acknowledgement after a successful upload is not faulted.
- `E20` checks one completed insertion, undo, redo and retained blob bytes. `E21` needs a binding-fault browser check.
- `E24` checks named retry/removal controls; it does not claim a full screen-reader audit.
- `I02` checks chooser availability and preview. API checks own folder/zip transfer; native picker traversal is not exercised.
- `I04` covers Unix symlinks; hardlink extra fields need an archive-format extension.
- `I06` covers path length and depth; filename byte boundaries need further checks.
- `I07` and `I08` cover excess zip/folder bytes, ratio, entries and pages. All inclusive maximum positive imports are not run.
- The bounded container records memory events and peak memory after rejected inputs. Five-minute transfer/conversion cancellation is not faulted.
- `I09` covers corrupt, truncated, encrypted, bad-CRC and unsupported compression. Split zip volumes are not generated.
- `I11` covers missing parts, duplicate manifest fields and byte mismatches. Every part/field cap is not enumerated.
- `I17` and `I18` cover title precedence, ordinary README/index pages and page-parent paths. Empty folders need a separate zip case.
- `I20` and `I21` cover malformed YAML, tags, depth and duplicate keys. Alias/scalar bounds and every Sotai property need further checks.
- `I23` to `I31` cover common links, references, HTML and wikilinks. Queries, all escapes, block fragments and all media constructs remain partial.
- `I33` checks equal-hash reuse. Different bytes under equal basenames need a further source-relative fixture.
- `I36` checks the Markdown byte boundary; a full search-vector stress case remains separate.
- `J04` injects one deferred content commit failure. It does not fault every SQL statement.
- `J05` kills the app during one held page commit. It does not enumerate every crash boundary.
- `J06` and `J07` repeat an actor retry key. A network-dropped start response and another actor reusing the key remain partial.
- `J08` checks fresh roots on a new manual import. It does not retry the interrupted job in the same case.
- `J09` to `J15` need credential/removal interleavings and code-bound TLA+ evidence.
- `J17` checks report rendering; the maximum-size hostile-title report is not generated.
- `J18` and `J19` check owned scratch on failure/restart. Live-owner preservation and a pre-admission disconnect remain partial.
- `U01` to `U25` have selected REST checks only. Stream truncation, storage faults, demo limits and S3 are not covered.
- `R01` needs the existing cover/sidebar/file-replacement regressions.
- `R04` and `R05` check attachment OCR exclusion and retained capability bytes. They do not replace OCR or binary-history gates.
- `R06` needs tree/search/backlink/graph/export ACL checks for imported pages.
- `R07` observes final peer text and local-only markers. It does not compare every Yjs snapshot/tombstone.
- `R08` uses the built Linux image with local storage. It does not establish S3 acceptance.
- `R09` and `R10` are report obligations. The report states proof limits and separates fixture errors.

A green selected run does not close the items named above. The coordinator retains those release evidence gaps.
