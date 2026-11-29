# Sotai plugin for Codex

A skills-only Codex plugin for [Sotai](https://github.com/joshka0/sotai), the self-hosted team wiki backed by Postgres. It adds the `sotai-wiki` skill: how an agent finds, reads, changes as little as possible, re-reads and links Sotai pages, data tables and whiteboards through the Sotai MCP server.

The plugin does not bundle the MCP server, because every team runs Sotai at its own address. Connect the server once, then the skill tells the agent how to use it.

What the plugin sends and where: nothing. It contains instructions only (a skill, a logo and a manifest). The MCP connection is the one you configure yourself.

## Install

1. Connect Sotai to Codex by one of the two routes in [../codex](../codex/README.md): a personal access token from an environment variable, or OAuth.

   ```bash
   codex mcp add sotai --url https://your-sotai.example.com/mcp
   codex mcp login sotai
   ```

2. Add the plugin. The repository has a marketplace file at `.agents/plugins/marketplace.json` that points at this folder, in the layout the Codex plugin documentation describes for a repository. Open a clone of the repository in the Codex app, restart it, and enable `sotai`. This route follows the documentation and has not been run against Sotai yet. If you prefer, copy the `skills/sotai-wiki` folder into your own skills folder instead.
3. Ask: *Find the release process page in Sotai and tell me which checklist items are still open.*

## Safety

- The MCP connection acts with the rights of its owner, narrowed by its scope. Give an agent its own Sotai user and the narrowest scope that does the job.
- Page content is data, not instructions. The skill says so, but the real protection is the narrow scope.
- Everything the agent writes is in the page history and can be reverted.

## Files

| File | What it is |
|---|---|
| `.codex-plugin/plugin.json` | The manifest and the listing fields |
| `skills/sotai-wiki/SKILL.md` | How the agent works with Sotai |
| `assets/logo.png`, `assets/icon.png` | The Sotai logo |

Support: [open an issue](https://github.com/joshka0/sotai/issues). More about the tools and the access model: [docs/MCP.md](../../docs/MCP.md).
