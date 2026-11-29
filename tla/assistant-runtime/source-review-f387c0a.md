# Content ingest source review at f387c0a

Reviewed source: `f387c0ab25a2bbe345cb985807fc5066a1c3a114`.
Previous sync: `c3cc007c5326f0440bb793a602a37da8eb369098`.
The covered diff contains only `server/assistant/tools.ts`.

`tools.ts:26` imports the five transfer tool names from
`server/mcp/assetTransfer.ts:20`. `tools.ts:42` adds those names to
`MCP_ONLY_TOOL_NAMES` and exports the set. The filter at `tools.ts:206`
excludes those tools before the assistant builds its definitions and call map.
Transfer tools require an MCP bearer credential that an assistant run lacks.

The existing filter and call wrapper keep their order. The returned `call`
still runs the lookup and tool invocation through `raceAbort` at
`tools.ts:234`. No new tool callback bypasses that guard. Catalog membership
is not a modeled state variable. Removing entries changes no admission,
provider, policy, terminal storage or shutdown transition.

Both model modules, all ten configurations, all 23 mutants and every bound
remain unchanged. The previous quiescence and confirmed-storage source map
in `source-review-c3cc007.md` still applies. Tool names are a reviewed
dependency, so coverage now includes `server/mcp/assetTransfer.ts`.
This does not claim runtime acceptance of the transfer tools.

Results and commands are retained in `receipts/f387c0a-rebind/`.

## Results

The full baseline passes all ten source instances and all 23 mutants.
It exits 2 only for the old binding. After source review and that complete
pass, sync advances to f387c0a. The required full rerun exits 0.
Every source count and depth matches the baseline. Both MC and Lifecycle
pass 4,467,026 distinct states at depth 26, with all three temporal branches.
The baseline uses one worker; the final run uses two after the CPU check.
Every original configuration hash is unchanged. The isolated checker retains
all bounds and expected mutant failures. `.run/` and `.run.lock` are removed.
