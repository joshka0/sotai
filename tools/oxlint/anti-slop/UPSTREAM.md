# Vendor provenance

- Incoming: k-mistele/anti-slop `b7c1619b4d51b4815e89ba3700a975a6ec54b8c3`.
- Recoverable base: `5360c123dfe89a20edab7b277099dd423247a8dd`.
- Layout: upstream `skills/install-anti-slop/assets/anti-slop`.
- All incoming source additions and entry-point changes are reconciled.
- Local deviation: `no-service-constructor-imports` allows `test/` and `tests/`, including its diagnostic description.
- Local policy: readable spacing remains disabled in the consumer config.
- The package retains its memod copy marker. No consumer rules or baseline counts change.
- Optional Jev and diff groups are not enabled. Their runtime dependencies are not added to the consumer.
- Verification and measured compatibility gaps: [trial report](../../../docs/lint/anti-slop-trial-2026-11-16.md).
- Pre-update source backup: `/private/tmp/finch-antislop-trial/before`.
