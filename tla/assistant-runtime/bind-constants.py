"""Bind timer defaults to source without importing the application."""
from pathlib import Path
import re
import sys

repo, config = map(Path, sys.argv[1:])
text = config.read_text()
if re.search(r'(?m)^    ToolCallLimit = \d+$', text):
    source = (repo / 'server/assistant/agentConfig.ts').read_text()
    matches = re.findall(r'(?m)^  toolCalls: ([\d_]+),$', source)
    if len(matches) != 1:
        raise SystemExit('Cannot bind ToolCallLimit: expected one source value')
    value = int(matches[0].replace('_', ''))
    if value <= 0:
        raise SystemExit('Invalid ToolCallLimit')
    text, count = re.subn(r'(?m)^    ToolCallLimit = \d+$', f'    ToolCallLimit = {value}', text)
    if count != 1:
        raise SystemExit('Cannot bind ToolCallLimit: expected one config value')
    config.write_text(text)
    if config.name == 'GrantRevocation.cfg':
        print(f'bound    ToolCallLimit = {value}')
    sys.exit(0)
runtime = (repo / 'server/assistant/runtime.ts').read_text()
drain = (repo / 'server/assistant/runDrain.ts').read_text()
store = (repo / 'server/assistant/runStore.ts').read_text()
patterns = {
    'AskMs': (runtime, r'ASSISTANT_ASK_TIMEOUT_MS\)\s*\|\|\s*([\d_]+)'),
    'AgentMs': (runtime, r'ASSISTANT_AGENT_TIMEOUT_MS\)\s*\|\|\s*([\d_]+)'),
    'IdleMs': (runtime, r'ASSISTANT_IDLE_TIMEOUT_MS\)\s*\|\|\s*([\d_]+)'),
    'ShutdownMs': (drain, r'export const RUNTIME_SHUTDOWN_MS = ([\d_]+)'),
    'TerminalWriteMs': (store, r'ASSISTANT_TERMINAL_WRITE_TIMEOUT_MS\)\s*\|\|\s*([\d_]+)'),
}
text = config.read_text()
if re.search(r'(?m)^    RemovalMs = \d+$', text):
    runs = (repo / 'server/assistant/runs.ts').read_text()
    patterns['RemovalMs'] = (runs, r'User removed; assistant shutdown timed out.*?([\d_]+)\);')
if re.search(r'(?m)^    ToolWriteMs = \d+$', text):
    writes = (repo / 'server/db/runWrites.ts').read_text()
    patterns['ToolWriteMs'] = (writes, r'ASSISTANT_TOOL_WRITE_TIMEOUT_MS\)\s*\|\|\s*([\d_]+)')
for name, (source, pattern) in patterns.items():
    matches = re.findall(pattern, source)
    if len(matches) != 1:
        raise SystemExit(f'Cannot bind {name}: expected one source value')
    value = int(matches[0].replace('_', ''))
    if value <= 0:
        raise SystemExit(f'Invalid timer default: {name}')
    text, count = re.subn(rf'(?m)^    {name} = \d+$', f'    {name} = {value}', text)
    if count != 1:
        raise SystemExit(f'Cannot bind {name}: expected one config value')
    if config.name == 'MC.cfg':
        print(f'bound    {name} = {value}')
config.write_text(text)
