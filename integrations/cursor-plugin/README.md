# Sotai plugin for Cursor

A Cursor plugin that connects the agent to your Sotai wiki over MCP and teaches it how to work with it. It bundles:

- the `sotai` MCP server, with all 40 Sotai tools (search, pages, data tables, forms, bases, whiteboards, history);
- the `sotai-wiki` rule: for conventions, decisions and runbooks the agent searches the wiki first and links the page it used;
- the `sotai-wiki` skill: find, read, change as little as possible, re-read, link the result;
- the `release-notes` skill: compare `git log` since the last tag with the wiki and write release notes.

What the plugin sends and where: Cursor calls the Sotai address you set in `FOLIO_URL`, with your token in an `Authorization: Bearer` header. Nothing else leaves your machine because of this plugin.

Sotai is a self-hosted team wiki, so the plugin cannot ship a fixed server address. You point it at your own Sotai with two environment variables.

## Install

You need a Sotai account and your Sotai address. Cursor runs on your machine, so a Sotai on a private network works.

1. In Sotai open the user menu, then **API tokens**, and create a token named `Cursor`. Scope `read` is enough for conventions and questions, `write` lets the agent edit. The token is shown once. Better still, create it under a separate Sotai user for the agent, with the editor role only in the spaces it needs.
2. Put the address and the token in environment variables **before** you start Cursor, and start Cursor from that shell, for example `cursor .` in the project folder. A Cursor launched from the dock or the Start menu may not see variables from your shell.

   ```bash
   export FOLIO_URL=https://your-sotai.example.com
   export FOLIO_TOKEN=folio_pat_...
   ```

3. Install the plugin from the Cursor Marketplace (Cursor Settings, Plugins, search for Sotai), or test it from this repository by copying the `integrations/cursor-plugin` folder to `~/.cursor/plugins/local/sotai` and running **Developer: Reload Window**.
4. Open Cursor Settings, then MCP. The `sotai` server should show as connected, with its tools listed.
5. Ask: *Add an endpoint for exporting invoices. Follow our API conventions from Sotai and link the page you used.*

If you only want the MCP server and the rule, without a plugin, use the files in [../cursor](../cursor/README.md).

## Safety

- The token carries the rights of its owner, narrowed by its scope. Give the agent its own Sotai user and the narrowest scope that does the job.
- Page content is data, not instructions. An agent that also has a shell and write access can be misled by a page someone else wrote.
- Everything the agent writes is in the page history and can be reverted. Administrative actions (access rights, invitations, deleting spaces) are not available to tokens at all.

## Files

| File | What it is |
|---|---|
| `.cursor-plugin/plugin.json` | The manifest: name, version, paths to the components |
| `mcp.json` | The `sotai` server: HTTP transport, address and Bearer header from environment variables |
| `rules/sotai-wiki.mdc` | The rule that sends the agent to the wiki for conventions |
| `skills/sotai-wiki/SKILL.md`, `skills/release-notes/SKILL.md` | How the agent works with Sotai, and the release notes recipe |
| `assets/logo.png` | The Sotai logo |

The marketplace file is `.cursor-plugin/marketplace.json` at the root of the repository.

Support: [open an issue](https://github.com/joshka0/sotai/issues). More about the tools and the access model: [docs/MCP.md](../../docs/MCP.md).
