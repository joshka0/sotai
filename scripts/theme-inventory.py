"""List raw colour occurrences for review; this is not the acceptance gate."""
from pathlib import Path
import re
import sys
from collections import Counter

PALETTE = r'(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)'
COLOUR = re.compile(
    rf'(?<![\w-])(?:bg|text|border|ring|outline|divide|decoration|fill|stroke|from|via|to|shadow|accent|caret)-(?:{PALETTE}-(?:50|[1-9]00|950)|white|black)(?:/\d+)?'
    rf'|--color-{PALETTE}-(?:50|[1-9]00|950)'
    r'|#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla)\([^)]*\)'
)
FIXED_FILES = {
    'web/src/tables/colors.ts', 'web/src/markdown/status.css',
    'web/src/diagrams/boardStickyNotes.ts', 'web/src/diagrams/boardCollab.ts',
    'web/src/editor/collab.ts', 'web/src/editor/remote-selections.ts',
    'web/src/tables/collab/awareness.ts', 'web/src/editor/copy-html.ts',
    'shared/status.ts', 'shared/highlight.ts',
}

def category(path, line):
    if path in FIXED_FILES:
        return 'content'
    if re.search(r'--sotai-bg-|sotai-bg-[a-z]|--(?:sotai-ed-callout|alert-)', line):
        return 'content'
    if path == 'web/src/app/graph/graphModel.ts':
        return 'graph-palette-review'
    return 'chrome-review'

counts = Counter()
files = Counter()
for root in ('web/src', 'server/export', 'shared'):
    for path in sorted(Path(root).rglob('*')):
        if path.suffix not in ('.ts', '.tsx', '.css'):
            continue
        if any(part in str(path) for part in ('.test.', '/fixtures', '/i18n/')):
            continue
        for number, line in enumerate(path.read_text().splitlines(), 1):
            for match in COLOUR.finditer(line):
                kind = category(str(path), line)
                counts[kind] += 1
                files[str(path)] += 1
                if '--summary' not in sys.argv:
                    print(f'{kind}\t{path}:{number}\t{match.group()}')
if '--summary' in sys.argv:
    print('classification\toccurrences')
    for kind, count in sorted(counts.items()):
        print(f'{kind}\t{count}')
    print(f'files\t{len(files)}')
    print('\nfile\toccurrences')
    for path, count in sorted(files.items()):
        print(f'{path}\t{count}')
