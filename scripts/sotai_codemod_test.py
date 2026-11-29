"""Run: python3 scripts/sotai_codemod_test.py (no services required)."""
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(os.environ.get('SOTAI_TEST_ROOT', Path(__file__).resolve().parents[1]))
SCRIPT = ROOT / 'scripts/rename-sotai.py'
GIT_ENV = {**os.environ, 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1'}

class CodemodContract(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix='sotai-codemod-')
        self.root = Path(self.tmp.name)
        self.git('init', '-q')
        self.put('package-lock.json', '{"name":"sotai"}\n')
    def tearDown(self):
        self.tmp.cleanup()
    def git(self, *args):
        return subprocess.check_output(['git', *args], cwd=self.root, text=True, env=GIT_ENV)
    def put(self, name, value):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(value)
        self.git('add', name)
    def run_script(self, *args):
        return subprocess.run(['python3', str(SCRIPT), *args], cwd=self.root, text=True, capture_output=True, env=GIT_ENV)
    def tree(self):
        return {str(p.relative_to(self.root)): p.read_bytes() for p in self.root.rglob('*') if p.is_file() and '.git' not in p.parts}
    def test_C1_preview_apply_and_second_apply(self):
        self.put('web/folio-brand.ts', 'export const brand = "Folio";\n')
        self.put('docs/adr/0001-tools.md', '# Tools\nUse `folio_table_query`.\n')
        before = self.tree()
        preview = self.run_script()
        self.assertEqual(preview.returncode, 0, preview.stderr)
        self.assertEqual(self.tree(), before)
        applied = self.run_script('--apply')
        self.assertEqual(applied.returncode, 0, applied.stderr)
        self.assertEqual(preview.stdout.replace('False', 'True'), applied.stdout)
        self.assertEqual((self.root/'web/sotai-brand.ts').read_text(), 'export const brand = "Sotai";\n')
        self.assertTrue((self.root/'docs/adr/0001-tools.md').read_text().startswith('# Tools\nUse `folio_table_query`.\n'))
        once, diff = self.tree(), self.git('diff', '--cached') + self.git('diff')
        again = self.run_script('--apply')
        self.assertEqual(again.returncode, 0, again.stderr)
        self.assertEqual(again.stdout.strip(), '0 replacements, 0 file renames, apply=True')
        self.assertEqual(self.tree(), once)
        self.assertEqual(self.git('diff', '--cached') + self.git('diff'), diff)
    def test_C2_audit_rejects_arbitrary_product_hits_and_details_groups_every_hit(self):
        self.put('web/current.ts', 'const title = "Folio";\n')
        self.put('db/migrations/001-old.sql', '-- folio_notify_tree\n')
        self.put('docs/adr/0001-old.md', 'Folio decision\n')
        self.put('web/config.ts', 'const setting = "FOLIO_SECRET";\n')
        result = self.run_script('--audit', '--audit-details')
        self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
        self.assertIn('Unexplained: 1 hits', result.stdout)
        for record in ['web/current.ts:1:', 'db/migrations/001-old.sql:1:', 'docs/adr/0001-old.md:1:', 'web/config.ts:1:']:
            self.assertIn(record, result.stdout)
        self.assertIn('Forward-only SQL history:', result.stdout)
        self.assertIn('Dated ADR history:', result.stdout)
        self.assertIn('Operator retains the FOLIO_* configuration namespace.', result.stdout)
    def test_C2_fixture_sounding_product_filename_does_not_hide_live_code(self):
        self.put('server/sotaiRuntime.ts', 'export const title = "Folio";\n')
        result = self.run_script('--audit')
        self.assertEqual(result.returncode, 1, result.stdout)
        self.assertIn('Unexplained: 1 hits', result.stdout)
    def test_C3_apply_keeps_deployment_selector_and_upstream_identifiers(self):
        text = '{{ if eq .component "folio" }}\nimage: ghcr.io/evergreen-it-dev/folio:latest\nrepository: https://github.com/evergreen-it-dev/folio\nwebsite: https://foliowiki.online\n'
        self.put('deploy/chart/templates/deployment.yaml', text)
        result = self.run_script('--apply')
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.root/'deploy/chart/templates/deployment.yaml').read_text(), text)

if __name__ == '__main__':
    unittest.main()
