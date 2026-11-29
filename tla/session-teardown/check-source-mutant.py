#!/usr/bin/env python3
"""Require the compiled page-agent response guard to reject stale lease reads."""
import hashlib
import itertools
import json
from pathlib import Path
import subprocess
import re
import sys
import time


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    repo = Path(__file__).resolve().parents[2]
    output = Path(sys.argv[1]).resolve() / str(time.time_ns())
    output.mkdir(parents=True)
    source = repo / 'web/src/app/fk/agentSurface/pageAgent.ts'
    test = 'web/src/app/fk/agentSurface/pageAgent.regression.test.ts'
    source_hash = digest(source)
    expected = set()
    stale = set()
    for transport, kind, retirement in itertools.product(
            ('page', 'WebMCP'), ('ordinary', 'secret'), ('current', 'session', 'screen', 'withdrawn')):
        ending = 'returns its settled view' if retirement == 'current' else f'refuses {retirement} retirement'
        name = f'{transport} {kind} call {ending}'
        expected.add(name)
        if retirement in ('session', 'screen'):
            stale.add(name)

    outcomes = {}
    for label, config in (
            ('positive', 'vitest.config.ts'),
            ('mutant', 'tla/session-teardown/source-mutant.config.mjs')):
        result_file = output / f'{label}.json'
        with (output / f'{label}.log').open('w') as log:
            result = subprocess.run([
                'node', 'node_modules/vitest/vitest.mjs', 'run', '--config', config, test,
                '--reporter=json', '--outputFile=' + str(result_file),
            ], cwd=repo, stdout=log, stderr=subprocess.STDOUT, check=False)
        report = json.loads(result_file.read_text())
        receipts = re.findall(r'SESSION_TEARDOWN_SOURCE_MUTANT (\{[^\n]*\})', (output / f'{label}.log').read_text())
        suites = report['testResults']
        assert len(suites) == 1 and suites[0]['message'] == '', f'{label}: suite/tool error'
        cases = suites[0]['assertionResults']
        assert len(cases) == len(expected), f'{label}: missing or duplicate case'
        assert {case['fullName'] for case in cases} == expected, f'{label}: changed case inventory'
        failed = {case['fullName'] for case in cases if case['status'] == 'failed'}
        assert all(case['status'] in ('passed', 'failed') for case in cases), f'{label}: skipped or incomplete case'
        if label == 'positive':
            assert result.returncode == 0 and not failed and report['success'], 'positive: response contract failed'
            assert not receipts, 'positive: source mutant executed in the control run'
        else:
            assert result.returncode == 1 and failed == stale, 'mutant: wrong failure set or tool exit'
            for case in cases:
                if case['status'] == 'failed':
                    messages = case['failureMessages']
                    assert len(messages) == 1 and messages[0].startswith('AssertionError:'), 'mutant: tool error is not a catch'
                    assert 'ok: false' in messages[0] and 'to match object' in messages[0], 'mutant: wrong assertion failed'
            assert len(receipts) == 1, 'mutant: expected one execution receipt from this run'
            mutation = json.loads(receipts[0])
            (output / 'applied.json').write_text(json.dumps(mutation, indent=2) + '\n')
            assert mutation['target'] == str(source) and mutation['occurrences'] == 1, 'mutant: wrong source plant'
            assert mutation['originalSha256'] == source_hash, 'mutant: transformed source differs before plant'
            assert mutation['mutatedSha256'] != source_hash, 'mutant: source plant did not change code'
        assert digest(source) == source_hash, 'product source changed during source mutant check'
        outcomes[label] = {'exit': result.returncode, 'passed': len(cases) - len(failed), 'failed': sorted(failed)}
    summary = {'property': 'QueryCallbacksAreCurrent', 'source_sha256': source_hash, 'test_sha256': digest(repo / test), 'outcomes': outcomes}
    (output / 'summary.json').write_text(json.dumps(summary, indent=2) + '\n')
    print(f'pass page-agent source mutant: 16 positive cases; 8 exact stale-response assertion failures; {output}')


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(f'FAIL page-agent source mutant: {error}', file=sys.stderr)
        sys.exit(1)
