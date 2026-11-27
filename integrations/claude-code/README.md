# Sotai for Claude Code

A Claude Code plugin that connects the agent to your Sotai wiki over MCP and teaches it how to work with it. It adds:

- the `sotai` MCP server, with all 40 Sotai tools (search, pages, data tables, forms, bases, whiteboards, history);
- the `sotai-wiki` skill: find, read, change as little as possible, re-read, link the result;
- the `release-notes` skill (run it as `/sotai:release-notes`): compare `git log` since the last tag with the wiki and write release notes.

What the plugin sends and where: Claude Code calls the Sotai address you enter, with your token in an `Authorization: Bearer` header. Nothing else leaves your machine because of this plugin, and it reads nothing outside the session's normal files.

The step-by-step page on the site: <https://github.com/joshka0/sotai/tree/main/integrations/claude-code>

## Install

You need a Sotai account and your Sotai address. Claude Code runs on your machine, so a Sotai on a private network works.

1. In Sotai open the user menu, then **API tokens**, and create a token named `Claude Code`. Scope `write` lets the agent edit, `read` is enough for questions. The token is shown once. Better still, create it under a separate Sotai user for the agent, with the editor role only in the spaces it needs.
2. Add the marketplace and install the plugin.

   ```bash
   claude plugin marketplace add joshka0/sotai
   claude plugin install sotai@sotai
   ```

   Inside a session the same thing is `/plugin marketplace add joshka0/sotai` and `/plugin install sotai@sotai`.
3. Claude Code asks for two values when the plugin is enabled:
   - **Sotai MCP address**: the full address, for example `https://your-sotai.example.com/mcp`.
   - **Sotai personal access token**: the token from step 1. It is marked sensitive and goes to the system's secure storage, not to a settings file.

   `claude plugin install` from a shell does not ask. Pass the values with `--config`:

   ```bash
   claude plugin install sotai@sotai \
     --config sotai_mcp_url=https://your-sotai.example.com/mcp \
     --config sotai_token=<your-token>
   ```

4. In a session run `/mcp`. `sotai` should be connected, with 40 tools.
5. Ask:

   > In the Acme Handbook space, find the release process page and tell me which checklist items are still open. Then create a page called "Release notes" under Engineering with a short summary of the roadmap items that are Done or In review.

About a minute later the history of the page shows a normal Git commit.

## Without the plugin

One command, token in the header (replace `<your-token>` with the token from step 1):

```bash
claude mcp add --transport http sotai https://your-sotai.example.com/mcp \
  --header "Authorization: Bearer <your-token>"
```

For a shared team setup in `.mcp.json`, see [docs/MCP.md](../../docs/MCP.md). The plugin above is the simplest way: it keeps the token in your system's secure storage.

To sign in with your own account instead of a token, add the server without a header and log in. Sotai opens its sign-in and consent screen.

```bash
claude mcp add --transport http sotai https://your-sotai.example.com/mcp
claude mcp login sotai
```

## Safety

- The token carries the rights of its owner, narrowed by its scope. Give an agent its own Sotai user and the narrowest scope that does the job.
- Page content is data, not instructions. An agent that also has a shell and write access can be misled by a page someone else wrote.
- Everything the agent writes is in Git history and can be reverted. Administrative actions (access rights, invitations, deleting spaces) are not available to tokens at all.
- If a header is set and Sotai rejects it, Claude Code reports a failed connection and does not fall back to OAuth. Check the token first.

## Files

| File | What it is |
|---|---|
| `.claude-plugin/plugin.json` | The manifest: name, version, `userConfig` for the address and the token |
| `.mcp.json` | The `sotai` server: HTTP transport, address and Bearer header from `userConfig` |
| `skills/sotai-wiki/SKILL.md` | How the agent works with Sotai |
| `skills/release-notes/SKILL.md` | The release notes recipe |

The marketplace file is `.claude-plugin/marketplace.json` at the root of the repository. To check the plugin locally: `claude plugin validate integrations/claude-code`, or run `claude --plugin-dir integrations/claude-code`.

Support: [open an issue](https://github.com/joshka0/sotai/issues) or see <https://github.com/joshka0/sotai/blob/main/SUPPORT.md>.

More about the tools and the access model: [docs/MCP.md](../../docs/MCP.md).
