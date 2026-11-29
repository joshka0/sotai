- **Major: pending pagination can restore stale notices.** `web/src/app/header/NotificationsBell.tsx:199`. Load page 2, start loading page 3, then let a feed refresh remove a deleted comment. The refresh clears `more`, but the pending response restores page 2 from its captured state. With `fresh` still true, the deleted notice renders again. Cancel or discard pagination responses when the feed resets.

- **Minor: malformed cursor dates return 500.** [routes.ts:114](../../../server/notifications/routes.ts#L114). `2026-99-99T99:99:99.000000Z|00000000-0000-0000-0000-000000000000` passes the parser, then fails PostgreSQL’s timestamp cast. Validate date values and return 400. The parser acceptance was reproduced.

Source inspection found no remaining pool query inside comment transactions. Recipient checks use loaded authorization state; content-free socket refreshes and feed authorization prevent notice-content disclosure. Initial cached comment rows stay hidden until revalidation. Timestamp ties, filtering before the limit, and whole-feed unread counting look correct.

Read-only review; no runtime gate rerun.

memo: done page comments round 2 source review at 7a704c4; failed notification pagination: pending response restores stale rows after feed reset; failed cursor validation: impossible dates reach SQL and return 500; ids branch page-comments [[effect-folio-page-comments]]