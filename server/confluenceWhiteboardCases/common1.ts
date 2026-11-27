import { LONG_STICKY_TEXT, adf } from './common0.js';


/**
 * The synthetic board.
 *
 * EVERY `position` here is the node's CENTRE, because that is what
 * WHITEBOARD_DOC_FORMAT stores — see the geom() comment in the module and the
 * three independent proofs behind it. The comment blocks below give each
 * node's resulting top-left so the expectations stay readable.
 *
 * `sec-1` also carries the attachment edges that pin the relation down:
 * `child.position === host.position - host.size/2 + offset`. `sec-2` carries
 * NONE, deliberately — a section with no attachments used to be read a
 * completely different way from one with them, which is how a real board ended
 * up with two coordinate systems on the same canvas.
 */
export function makeDoc(): unknown {
  return {
    version: 1,
    type: 'whiteboard',
    nodes: {
      'sec-1': {
        id: 'sec-1',
        type: 'section',
        zIndex: 0,
        title: 'Zone A',
        // The shape that broke the naive reader: geometry present but zeroed,
        // the only real size in legacyGeometry. centre (200,150) -> top-left (0,0)
        geometry: { position: { x: 0, y: 0 }, size: { x: 0, y: 0 } },
        legacyGeometry: { position: { x: 200, y: 150 }, size: { x: 400, y: 300 } },
        color: 'palette.light.blue.200',
      },
      'sec-2': {
        id: 'sec-2',
        type: 'section',
        zIndex: 0,
        title: 'Zone B',
        // No attachment edges at all. centre (1000,1000) -> top-left (900,950).
        legacyGeometry: { position: { x: 1000, y: 1000 }, size: { x: 200, y: 100 } },
        color: 'palette.light.gray.100',
      },
      'sticky-1': {
        id: 'sticky-1',
        type: 'sticky',
        zIndex: 1,
        geometry: { position: { x: 100, y: 100 }, size: { x: 160, y: 120 } }, // -> (20,40)
        text: adf(LONG_STICKY_TEXT),
        color: 'palette.light.yellow.300',
        fontScale: 1,
      },
      'shape-rect': {
        id: 'shape-rect',
        type: 'shape',
        zIndex: 2,
        geometry: { position: { x: 180, y: 110 }, size: { x: 240, y: 60 } }, // -> (60,80)
        text: adf('Rectangle'),
        shape: 'rectangle',
        fillEnabled: true,
        color: 'palette.light.yellow.300',
        strokeColor: 'palette.dark.gray.200',
        fontScale: 1,
        alignment: 'center',
        verticalAlignment: 'middle',
      },
      'shape-ellipse': {
        id: 'shape-ellipse',
        type: 'shape',
        zIndex: 3,
        geometry: { position: { x: 600, y: 140 }, size: { x: 200, y: 120 } }, // -> (500,80)
        text: adf('Oval'),
        shape: 'ellipse',
        fillEnabled: true,
        color: 'palette.light.green.200',
        fontScale: 1,
      },
      'shape-diamond': {
        id: 'shape-diamond',
        type: 'shape',
        zIndex: 4,
        geometry: { position: { x: 610, y: 380 }, size: { x: 220, y: 160 } }, // -> (500,300)
        text: adf('Decision?'),
        shape: 'diamond',
        fillEnabled: false,
        fontScale: 1,
      },
      'text-fixed': {
        id: 'text-fixed',
        type: 'text',
        zIndex: 5,
        geometry: { position: { x: 120, y: 420 }, size: { x: 200, y: 40 } }, // -> (20,400)
        text: adf('A heading with a fixed width that wraps around'),
        color: 'palette.dark.gray.300',
        fontScale: 1.5,
        alignment: 'left',
        allowFlexibleWidth: false,
      },
      'text-flex': {
        id: 'text-flex',
        type: 'text',
        zIndex: 6,
        // allowFlexibleWidth -> `geometry` is the 34px stub; the real laid-out
        // box is the one in legacyGeometry. centre (260,150.5) -> top-left (100,120)
        geometry: { position: { x: 117, y: 137 }, size: { x: 34, y: 34 } },
        legacyGeometry: { position: { x: 260, y: 150.5 }, size: { x: 320, y: 61 } },
        text: adf('Flexible text'),
        color: 'palette.dark.gray.300',
        fontScale: 1,
        allowFlexibleWidth: true,
      },
      'conn-1': {
        id: 'conn-1',
        type: 'connector',
        zIndex: 7,
        // Stale start/end on purpose: an associated connector must ignore
        // these and recompute from the anchors + the FINAL shape geometry.
        start: { x: -5000, y: -5000 },
        end: { x: -4000, y: -4000 },
        sourceAnchor: { left: 1, top: 0.5 },
        targetAnchor: { left: 0, top: 0.5 },
        presentation: 'dynamic',
        startCap: 'none',
        endCap: 'arrow',
        color: 'palette.dark.gray.200',
        stroke: 'medium',
        strokeStyle: 'dashed',
      },
      'conn-1-waypoint-1': {
        id: 'conn-1-waypoint-1',
        type: 'pathWaypoint',
        zIndex: 8,
        order: 1,
        // a 1x1..6x6 marker; its CENTRE is the point routed through
        geometry: { position: { x: 420, y: 30 }, size: { x: 6, y: 6 } },
      },
      // How the REAL export ships a waypoint: no '-waypoint' suffix, bound to
      // its connector by an attachment edge instead.
      'path-waypoint-conn-3-abc': {
        id: 'path-waypoint-conn-3-abc',
        type: 'pathWaypoint',
        zIndex: 8,
        order: 1000446,
        legacyGeometry: { position: { x: 250, y: 900 }, size: { x: 1, y: 1 } },
      },
      'conn-1-path-label': {
        id: 'conn-1-path-label',
        type: 'pathLabel',
        zIndex: 9,
        text: adf('leads to'),
        color: 'palette.dark.gray.300',
        fontScale: 1,
      },
      // A second connector with NO association: raw start/end are used as-is,
      // and its label is bound through an explicit attachment edge rather
      // than the '-path-label' naming convention.
      'conn-2': {
        id: 'conn-2',
        type: 'connector',
        zIndex: 10,
        start: { x: 100, y: 600 },
        end: { x: 400, y: 700 },
        startCap: 'arrow',
        endCap: 'arrow',
        stroke: 'small',
      },
      'label-for-conn-2': {
        id: 'label-for-conn-2',
        type: 'pathLabel',
        zIndex: 11,
        text: adf('via edge'),
        fontScale: 1,
      },
      // Round 24b point 4: dynamic == an ELBOW connector. No waypoints, so the
      // route is ours to compute: right edge of shape-rect -> top edge of
      // shape-diamond.
      'conn-elbow': {
        id: 'conn-elbow',
        type: 'connector',
        zIndex: 10,
        start: { x: 0, y: 0 },
        end: { x: 0, y: 0 },
        sourceAnchor: { left: 1, top: 0.5 },
        targetAnchor: { left: 0.5, top: 0 },
        presentation: 'dynamic',
        endCap: 'arrow',
      },
      // A dynamic connector whose waypoint arrives the way the real export
      // ships one (attachment edge, `path-waypoint-…` id).
      'conn-3': {
        id: 'conn-3',
        type: 'connector',
        zIndex: 10,
        start: { x: 100, y: 800 },
        end: { x: 400, y: 1000 },
        presentation: 'dynamic',
        endCap: 'arrow',
      },
      // `path`: the same geometry as a connector, minus the association. Used
      // to be dropped on the floor without a word.
      'path-1': {
        id: 'path-1',
        type: 'path',
        zIndex: 11,
        start: { x: -100, y: -100 },
        end: { x: 300, y: -100 },
        presentation: 'straight',
        startCap: 'none',
        endCap: 'arrow',
        color: 'palette.dark.gray.200',
        stroke: 'small',
        strokeStyle: 'solid',
      },
      // An image needs a Media API round trip we cannot make offline; a sticker
      // is a Confluence-hosted asset. Both used to disappear silently.
      'img-1': {
        id: 'img-1',
        type: 'image',
        zIndex: 12,
        legacyGeometry: { position: { x: 1500, y: 300 }, size: { x: 400, y: 200 } }, // -> (1300,200)
        fileId: '163fa55b-7c0a-45b8-85fe-c3d3166f0684',
        mimeType: 'image/png',
      },
      'sticker-1': {
        id: 'sticker-1',
        type: 'sticker',
        zIndex: 12,
        legacyGeometry: { position: { x: 1500, y: 600 }, size: { x: 85, y: 85 } },
        stickerId: 'Race-Car',
      },
      // A sticky whose text cannot possibly fit: Confluence shrinks the writing
      // and keeps the 144x144 tile, it does not grow the tile.
      'sticky-crowded': {
        id: 'sticky-crowded',
        type: 'sticky',
        zIndex: 1,
        geometry: { position: { x: 1000, y: 1500 }, size: { x: 144, y: 144 } },
        text: adf(`${LONG_STICKY_TEXT} ${LONG_STICKY_TEXT} ${LONG_STICKY_TEXT}`),
        color: 'palette.light.gray.100',
        fontScale: 1,
      },
      // Lists and an inline link — the ADF shapes that used to be flattened
      // into markerless, double-spaced prose with the URL thrown away.
      'sticky-list': {
        id: 'sticky-list',
        type: 'sticky',
        zIndex: 1,
        geometry: { position: { x: 1400, y: 1500 }, size: { x: 240, y: 144 } },
        text: JSON.stringify({
          version: 1,
          type: 'doc',
          content: [
            {
              type: 'orderedList',
              attrs: { order: 1 },
              content: [
                { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'first' }] }] },
                { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'second' }] }] },
              ],
            },
            {
              type: 'bulletList',
              content: [
                {
                  type: 'listItem',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'report', marks: [{ type: 'link', attrs: { href: 'https://docs.example.com/report' } }] }],
                    },
                  ],
                },
              ],
            },
          ],
        }),
        fontScale: 1,
      },
      'sl-1': {
        id: 'sl-1',
        type: 'smartLink',
        zIndex: 12,
        geometry: { position: { x: 830, y: 530 }, size: { x: 260, y: 60 } }, // -> (700,500)
        url: 'https://example.atlassian.net/wiki/spaces/DOCS/pages/777/Target',
        fontScale: 1,
      },
      'sl-2': {
        id: 'sl-2',
        type: 'smartLink',
        zIndex: 13,
        // No geometry at all -> goes into the "links from the board" column.
        url: 'https://example.atlassian.net/wiki/spaces/DOCS/pages/888/Other',
        text: adf('Another page'),
      },
      'stamp-1': {
        id: 'stamp-1',
        type: 'stamp',
        zIndex: 14,
        geometry: { position: { x: 324, y: 524 }, size: { x: 48, y: 48 } }, // -> (300,500)
        stampId: 'rocket',
      },
      'stamp-2': {
        id: 'stamp-2',
        type: 'stamp',
        zIndex: 15,
        geometry: { position: { x: 384, y: 524 }, size: { x: 48, y: 48 } },
        stampId: 'unicorn-xyz',
      },
      'comment-1': {
        id: 'comment-1',
        type: 'comment',
        zIndex: 16,
        geometry: { position: { x: 950, y: 950 }, size: { x: 100, y: 100 } },
        text: adf('a comment is not carried over'),
      },
    },
    edges: {
      'e-assoc-1': { id: 'e-assoc-1', type: 'association', sourceNode: 'shape-rect', targetNode: 'shape-ellipse' },
      // The association edge's id IS the connector node's id -- that is how the
      // export binds a connector to the pair it joins.
      'conn-1': { id: 'conn-1', type: 'association', sourceNode: 'shape-rect', targetNode: 'shape-ellipse' },
      'conn-elbow': { id: 'conn-elbow', type: 'association', sourceNode: 'shape-rect', targetNode: 'shape-diamond' },
      /**
       * THE relation that fixes the coordinate system, verbatim from the
       * export: `child.position === host.position - host.size/2 + offset`.
       * sec-1's centre is (200,150) and its size 400x300, so its top-left is
       * (0,0) and `offset` is measured from there:
       *   sticky-1   centre (100,100)   = (0,0) + (100,100)
       *   shape-rect centre (180,110)   = (0,0) + (180,110)
       *   text-flex  centre (260,150.5) = (0,0) + (260,150.5)
       * The previous fixture asserted the opposite ("offset is the child's
       * position relative to the section"), which is why the test stayed green
       * while every board came out shifted by half its own size.
       */
      'sticky-1': { id: 'sticky-1', type: 'attachment', source: 'sec-1', offset: { x: 100, y: 100 } },
      'shape-rect': { id: 'shape-rect', type: 'attachment', source: 'sec-1', offset: { x: 180, y: 110 } },
      'text-flex': { id: 'text-flex', type: 'attachment', source: 'sec-1', offset: { x: 260, y: 150.5 } },
      'label-for-conn-2': { id: 'label-for-conn-2', type: 'attachment', source: 'conn-2' },
      'path-waypoint-conn-3-abc': { id: 'path-waypoint-conn-3-abc', type: 'attachment', source: 'conn-3' },
    },
  };
}

