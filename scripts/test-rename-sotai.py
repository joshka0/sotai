#!/usr/bin/env python3
"""Independent C1-C3 contract checks. Run: python3 scripts/test-rename-sotai.py.
Only disposable temporary fixture repositories are changed.
"""
import os
import pathlib
import shutil
import subprocess
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
GIT_ENV = {**os.environ, 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1'}


def run(root, *args):
    return subprocess.run(args, cwd=root, text=True, capture_output=True, env=GIT_ENV)


def snapshot(root):
    return {str(p.relative_to(root)): p.read_bytes() for p in root.rglob('*') if p.is_file() and '.git' not in p.relative_to(root).parts}


class RenameContract(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix='sotai-codemod-contract-')
        self.addCleanup(self.directory.cleanup)
        self.root = pathlib.Path(self.directory.name)
        (self.root / 'scripts').mkdir()
        shutil.copy2(ROOT / 'scripts/rename-sotai.py', self.root / 'scripts/rename-sotai.py')
        self.write('package-lock.json', '{"name":"sotai"}\n')
        result = run(self.root, 'git', 'init', '-q')
        self.assertEqual(result.returncode, 0, result.stderr)

    def write(self, path, content):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content)

    def track(self):
        result = run(self.root, 'git', 'add', '.')
        self.assertEqual(result.returncode, 0, result.stderr)

    def command(self, *args):
        return run(self.root, 'python3', 'scripts/rename-sotai.py', *args)

    def test_dry_run_apply_and_second_apply_agree(self):
        self.write('web/src/folio-brand.ts', 'export const product = "Folio";\n')
        self.write('server/mcp/example.ts', 'server.registerTool("share_node", {});\n')
        self.write('web/src/offline-names.ts', 'const db = "folio-offline"; const updates = "folio-y2:";\n')
        self.write('deploy/example.yaml', 'image: evergreen-it-dev/folio:stable\nurl: https://foliowiki.online\n')
        self.track()
        before = snapshot(self.root)
        dry = self.command()
        self.assertEqual(dry.returncode, 0, dry.stderr)
        self.assertEqual(snapshot(self.root), before, 'Dry run mutated files or paths')
        applied = self.command('--apply')
        self.assertEqual(applied.returncode, 0, applied.stderr)
        self.assertEqual(dry.stdout.replace('apply=False', 'apply=True'), applied.stdout)
        first = snapshot(self.root)
        self.assertNotEqual(first, before, 'Fixture must exercise a real rename')
        self.assertEqual((self.root / 'web/src/sotai-brand.ts').read_text(), 'export const product = "Sotai";\n')
        self.assertIn('"sotai_share_node"', (self.root / 'server/mcp/example.ts').read_text())
        self.assertEqual((self.root / 'web/src/offline-names.ts').read_text(), before['web/src/offline-names.ts'].decode())
        self.assertEqual((self.root / 'deploy/example.yaml').read_bytes(), before['deploy/example.yaml'])
        first_diff = run(self.root, 'git', 'diff', '--binary', 'HEAD').stdout if run(self.root, 'git', 'rev-parse', '--verify', 'HEAD').returncode == 0 else run(self.root, 'git', 'diff', '--binary').stdout
        second = self.command('--apply')
        self.assertEqual(second.returncode, 0, second.stderr)
        self.assertEqual(snapshot(self.root), first, 'Second apply changed content or paths')
        self.assertEqual(run(self.root, 'git', 'diff', '--binary').stdout, first_diff)
        self.assertIn('0 replacements, 0 file renames', second.stdout)

    def test_audit_rejects_unexplained_product_hits_even_in_allowed_family_paths(self):
        self.write('web/src/current-product.ts', 'export const name = "Folio";\n')
        self.write('server/sotaiUnexpected.ts', 'export const product = "Folio";\n')
        self.track()
        audited = self.command('--audit')
        self.assertNotEqual(audited.returncode, 0, 'Audit silently accepted current product code')
        details = self.command('--audit-details')
        output = details.stdout + details.stderr
        self.assertIn('web/src/current-product.ts:1', output)
        self.assertIn('server/sotaiUnexpected.ts:1', output)

    def test_live_chart_preserves_upstream_image_and_immutable_component(self):
        # The live artifact, unlike a source symbol, must keep these bytes.
        chart = ROOT / 'deploy/chart/sotai'
        helpers = (chart / 'templates/_helpers.tpl').read_text()
        deployment = (chart / 'templates/sotai-deployment.yaml').read_text()
        self.assertIn('eq .component "folio"', helpers)
        self.assertRegex(deployment, r'selectorLabels" \(dict "root" \. "component" "folio"\)')
        self.assertNotRegex(deployment, r'selectorLabels" \(dict "root" \. "component" "sotai"\)')



if __name__ == '__main__':
    unittest.main()
