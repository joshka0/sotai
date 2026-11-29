#!/usr/bin/env python3
"""Rename Folio to Sotai in tracked source. Rerun it on any branch: a second run changes nothing.

Temporary tool. Remove it when every open branch has landed after the rename.
Usage: python3 scripts/rename-sotai.py [--apply]. Without --apply it prints the counts only.
"""
import re, subprocess, sys

# Each exclusion is an intentional domain boundary. --audit reports every hit
# under exactly one reason; an unexplained hit fails the audit.
PATH_ALLOWANCES = [
    ('Historical gate evidence: keep recorded commands, outputs and baselines reproducible.', r'(^|/)(artifacts|receipts|baseline|goldens?|results)/|\.receipt\.json$|(^|/)(?:results|first-attempt|retry-results)\.json$'),
    ('Forward-only SQL history: old identifiers are migration inputs, never rewritten.', r'^db/migrations/'),
    ('Dated ADR history: preserve the decision text; append dated MCP rename notes.', r'^docs/adr/'),
    ('Pinned formal models and proof evidence: rename needs a separate proof rebind.', r'^tla/|^authz/.*(?:frozen|proven|receipt|VERIFICATION)'),
    ('Dated release history: only the Unreleased section changes.', r'^CHANGELOG\.md$'),
    ('Codemod vocabulary: the source names are required transformation inputs.', r'^scripts/rename-sotai\.py$'),
    ('Rename failure contract: old markers are the required test inputs.', r'^docs/design/sotai-rename-FAILURE-LIST\.md$'),
    ('Legacy migration inputs and regression fixtures: exercise old stored names.', r'^server/sotai[^/]*\.test\.ts$|^server/sotai(?:DataMigration|LegacyPages|LegacyWorld)\.ts$|^shared/legacyMarkers\.pure(?:\.test)?\.ts$|^web/src/app/legacyStorage(?:[.][^/]+)?\.ts$|^server/theme/brand-source\.test\.ts$|^scripts/(?:test-rename-sotai|sotai_codemod_test)\.py$|^shared/sotaiExtendedMarkers\.pure\.test\.ts$'),
    ('Historical investigation reports and deployment receipts: recorded evidence stays intact.', r'(^|/)[^/]*(report|REPORT)[^/]*\.md$|^docs/orbstack-proof/|^docs/content-store/'),
    ('Old markers stay in stored text: this code and its tests name them.', r'^shared/legacyMarkerClasses\.ts$|^server/legacyMarkers\.[^/]*\.test\.ts$|^server/export/print\.legacyMarkerClasses\.test\.ts$|^web/test/markdown/legacyMarkerClasses\.test\.ts$'),
    ('Binary asset: it is not source text.', r'\.(png|jpe?g|gif|webp|pdf|woff2?|ico|zip|gz|mp4)$'),
]
TOKEN_ALLOWANCES = [
    ('Unrelated English word: portfolio is not a product identifier.', r'(?i:portfolio)'),
    ('Repository and folder rename requires the operator final confirmation.', r'effect[-_]?folio[\w./-]*'),
    ('Space metadata format stays .folio, including legacy sidecar extensions.', r'(?<![\w)\].])\.folio(?![-\w])|\}\.folio\b|acme\.folio'),
    ('Issued PAT and OAuth token formats stay valid for external consumers.', r'folio_(?:pat|oat|ort)_\w*'),
    ('Operator retains the FOLIO_* configuration namespace.', r'FOLIO_(?:\w+|\*)'),
    ('Upstream owns the repository and image identifiers.', r'evergreen-it-dev/folio[\w./:-]*'),
    ('MIT attribution: the upstream copyright notice, the fork credit and the inherited-name notes name the original project.', r'Evergreen and Folio contributors|fork of \[?Folio\]?|(?:upstream|from) Folio\b'),
    ('Upstream owns the foliowiki domains.', r'(?i:foliowiki)[\w.-]*'),
    ('Registered Entra delegated API scopes cannot be renamed locally.', r'Folio\.(?:Read|Write)'),
    ('Legacy-brand rejection checks must still reject the old brand.', r'\\bFolio\\b|legacy Folio'),
    ('Live Deployment component selector is immutable.', r'"component" "folio"|eq \.component "folio"'),
    ('Retain unsynced IndexedDB data and its current ownership boundary.', r'folio-offline|folio-y2:|folio-y-'),
    ('Legacy table reader accepts stored pre-migration attributes.', r'\(\?:sotai\|folio\)-table'),
    ('Existing Postgres role, password and database are operational identities.', r'postgres(?:ql)?://folio:folio@[^\s/\'"`]+/folio|POSTGRES_(?:USER|DB|PASSWORD):\s*"?folio\w*|(?:pg_isready|psql)[^\n]*-U\s+folio(?:\s+-d\s+folio)?'),
]
PATH_RULES = [(reason, re.compile(pattern)) for reason, pattern in PATH_ALLOWANCES]
TOKEN_RULES = [(reason, re.compile(pattern)) for reason, pattern in TOKEN_ALLOWANCES]
SKIP_PATH = re.compile('|'.join('(?:' + pattern + ')' for _, pattern in PATH_ALLOWANCES))
KEEP = re.compile('|'.join('(?:' + pattern + ')' for _, pattern in TOKEN_ALLOWANCES))

# Freeze the public MCP rename, including tools added after the original port.
# Ordinary fetch/search language and HTTP APIs must not be renamed as tools.
MCP_NAMES = {'begin_asset_upload': 'sotai_begin_asset_upload', 'board_ops': 'sotai_board_ops', 'cancel_asset_upload': 'sotai_cancel_asset_upload', 'check_diagram': 'sotai_check_diagram', 'complete_asset_upload': 'sotai_complete_asset_upload', 'create_board': 'sotai_create_board', 'create_form': 'sotai_create_form', 'create_page': 'sotai_create_page', 'fetch': 'sotai_fetch', 'get_asset_upload': 'sotai_get_asset_upload', 'get_backlinks': 'sotai_get_backlinks', 'get_graph': 'sotai_get_graph', 'get_page_metadata': 'sotai_get_page_metadata', 'list_my_tasks': 'sotai_list_my_tasks', 'list_orphans': 'sotai_list_orphans', 'list_properties': 'sotai_list_properties', 'list_spaces': 'sotai_list_spaces', 'list_tags': 'sotai_list_tags', 'list_tree': 'sotai_list_tree', 'list_unresolved_links': 'sotai_list_unresolved_links', 'query_base': 'sotai_query_base', 'read_page': 'sotai_read_page', 'rename_tag': 'sotai_rename_tag', 'resolve_sotai_url': 'sotai_resolve_url', 'save_base': 'sotai_save_base', 'search': 'sotai_search', 'search_pages': 'sotai_search_pages', 'set_page_properties': 'sotai_set_page_properties', 'share_node': 'sotai_share_node', 'sotai_table_add_column': 'sotai_table_add_column', 'sotai_table_create': 'sotai_table_create', 'sotai_table_delete': 'sotai_table_delete', 'sotai_table_delete_column': 'sotai_table_delete_column', 'sotai_table_delete_view': 'sotai_table_delete_view', 'sotai_table_insert': 'sotai_table_insert', 'sotai_table_list': 'sotai_table_list', 'sotai_table_query': 'sotai_table_query', 'sotai_table_save_view': 'sotai_table_save_view', 'sotai_table_schema': 'sotai_table_schema', 'sotai_table_update': 'sotai_table_update', 'sotai_table_update_column': 'sotai_table_update_column', 'update_board': 'sotai_update_board', 'update_form': 'sotai_update_form', 'update_page': 'sotai_update_page', 'write_asset_upload_chunk': 'sotai_write_asset_upload_chunk'}
MCP_NAMES['resolve_folio_url'] = 'sotai_resolve_url'
MCP_NAMES.update({'page_history': 'sotai_page_history', 'page_at_sha': 'sotai_page_at_sha'})
WORD = re.compile(r'folio', re.IGNORECASE)
MAP = {'folio': 'sotai', 'Folio': 'Sotai', 'FOLIO': 'SOTAI'}


def swap(text):
    out, at, n = [], 0, 0
    for m in KEEP.finditer(text):
        part, k = WORD.subn(lambda w: MAP.get(w.group(0), 'sotai'), text[at:m.start()])
        out += [part, m.group(0)]
        n += k
        at = m.end()
    part, k = WORD.subn(lambda w: MAP.get(w.group(0), 'sotai'), text[at:])
    out.append(part)
    return ''.join(out), n + k


def rename_tools(text, path):
    for old, new in MCP_NAMES.items():
        if old == new or old not in text:
            continue
        text = text.replace('outputSchemas.' + old, 'outputSchemas.' + new)
        if old not in ('search', 'fetch'):
            text = re.sub(r'(?<![\w])' + re.escape(old) + r'(?![\w])', new, text)
        elif (path.startswith(('server/mcp', 'server/assistant', 'e2e/', 'integrations/', 'skills/'))
              or path.endswith('.md')
              or (path.startswith('server/') and re.search(
                  r'\b(?:callTool|build(?:Folio|Sotai)McpServer|openAssistantTools)\b|mcpBuilders/', text))):
            # Exact wire-name literals and output-schema property access only.
            if path not in ('e2e/expected-principal/audit-fetch.ts',):
                # A literal that names a global for a test double (`vi.stubGlobal('fetch', ...)`,
                # `vi.spyOn(globalThis, 'fetch')`, `vi.stubEnv(...)`) is not a tool name. The call may span lines.
                doubles = [m.span(1) for m in re.finditer(
                    r"(?:stubGlobal|spyOn|stubEnv)\(\s*(?:[^,()'\"`]*,\s*)?((['\"`])" + old + r"\2)", text)]
                text = re.sub(r"(['\"`])" + old + r"\1",
                              lambda m: m[0] if any(start <= m.start() < end for start, end in doubles) else m[1] + new + m[1],
                              text)
            text = text.replace('outputSchemas.' + old, 'outputSchemas.' + new)
            if path == 'server/mcpOutputSchemas.ts':
                text = re.sub(r'(?m)^(  )' + old + r':', r'\1' + new + ':', text)
    return text


def adr_note(text):
    marker = '2026-11-14 Sotai rename:'
    previous = re.search(r'(?m)^\d{4}-\d{2}-\d{2} Sotai rename:', text)
    if previous:
        text = text[:previous.start()].rstrip() + '\n'
    names = []
    for old, new in MCP_NAMES.items():
        if old in ('search', 'fetch') and not any(
            re.search(r'\b(?:MCP|tools?|deep research|company knowledge)\b', line, re.I)
            and re.search(r'`' + old + r'(?:`|\()', line)
            for line in text.splitlines()
        ):
            continue
        if old != new and re.search(r'(?<![\w])' + re.escape(old) + r'(?![\w])', text):
            names.append('`' + new + '`')
    # Earlier ADRs use the pre-codemod table names.
    for old in sorted(set(re.findall(r'\bfolio_[a-z_]+', text))):
        if old.startswith(('folio_pat_', 'folio_oat_', 'folio_ort_')):
            continue
        names.append('`' + old.replace('folio_', 'sotai_', 1) + '`')
    if names:
        text = text.rstrip() + '\n\n' + marker + ' Current MCP tool names: ' + ', '.join(sorted(set(names))) + '. Historical text above is unchanged.\n'
    return text


def audit(files):
    groups = {}
    unknown = []
    for path in files:
        try:
            lines = open(path, encoding='utf-8').read().splitlines()
        except (UnicodeDecodeError, IsADirectoryError, FileNotFoundError):
            continue
        path_reason = next((reason for reason, pattern in PATH_RULES if pattern.search(path)), None)
        for number, line in enumerate(lines, 1):
            if not WORD.search(line):
                continue
            spans = [(match.start(), match.end(), reason) for reason, pattern in TOKEN_RULES for match in pattern.finditer(line)]
            for hit in WORD.finditer(line):
                reason = path_reason or next((reason for start, end, reason in spans if start <= hit.start() and hit.end() <= end), None)
                record = f'{path}:{number}:{line}'
                if reason:
                    groups.setdefault(reason, []).append(record)
                else:
                    unknown.append(record)
    for reason, hits in sorted(groups.items()):
        print(f'{reason}: {len(hits)} hits')
        if '--audit-details' in sys.argv:
            for hit in dict.fromkeys(hits):
                print(hit)
    print(f'Unexplained: {len(unknown)} hits')
    for hit in dict.fromkeys(unknown):
        print(hit)
    return bool(unknown)


def main():
    apply = '--apply' in sys.argv
    files = subprocess.check_output(['git', 'ls-files'], text=True).splitlines()
    if '--audit' in sys.argv or '--audit-details' in sys.argv:
        sys.exit(audit(files))
    edits = names = 0
    for f in files:
        if f.startswith('docs/adr/'):
            text = open(f, encoding='utf-8').read()
            new = adr_note(text)
            if new != text:
                edits += 1
                if apply:
                    open(f, 'w', encoding='utf-8').write(new)
            continue
        if (SKIP_PATH.search(f) and f != 'CHANGELOG.md') or f == 'package-lock.json':
            continue
        try:
            text = open(f, encoding='utf-8').read()
        except (UnicodeDecodeError, IsADirectoryError, FileNotFoundError):
            continue
        history = ''
        if f == 'CHANGELOG.md':
            match = re.search(r'(?m)^## \[\d', text)
            if match:
                text, history = text[:match.start()], text[match.start():]
        renamed = rename_tools(text, f)
        new, n = swap(renamed)
        n += int(renamed != text)
        new += history
        if n:
            edits += n
            if apply:
                open(f, 'w', encoding='utf-8').write(new)
    for f in files:
        reason = next((reason for reason, pattern in PATH_RULES if pattern.search(f)), None)
        if reason and reason != 'Binary asset: it is not source text.':
            continue
        new, n = swap(f)
        if n:
            names += 1
            if apply:
                subprocess.check_call(['mkdir', '-p', new.rsplit('/', 1)[0]]) if '/' in new else None
                subprocess.check_call(['git', 'mv', f, new])
    if apply:
        lock = open('package-lock.json', encoding='utf-8').read()
        old = '"name": "folio"'
        assert lock.count(old) in (0, 2), 'package-lock root name changed shape'
        open('package-lock.json', 'w', encoding='utf-8').write(lock.replace(old, '"name": "sotai"'))
    print(f'{edits} replacements, {names} file renames, apply={apply}')


if __name__ == '__main__':
    main()
