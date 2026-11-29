# Space list scaling failures

- SL01: GET /api/spaces enumerates every readable page again for each space.
  One request must use one page enumeration for memberships and one for all counts.
  The regression uses three small spaces and counts real kernel calls, without timing limits.
- SL02: Batched counts include restricted pages or `.agent` pages an ordinary viewer cannot read.
  Counts must equal the existing `readablePageIds` result for each member space.
- SL03: A subsequent grant or restriction change leaves an old count.
  The next request must use current authority, with no retained page-count cache.
- SL04: A guest gains member metadata through the count query.
  A guest space keeps only its existing name, slug and guest role.
- SL05: The timing harness measures an error or omits pages.
  Every timed response must return 200, all seeded spaces and the exact sum of page counts.
