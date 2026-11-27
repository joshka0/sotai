# Sotai for Codex

Codex reads its MCP servers from one `config.toml`, shared by the CLI, the ChatGPT desktop app and the IDE extension. Add Sotai once and each of them can search and update your wiki.

Step-by-step page on the site: <https://github.com/joshka0/sotai/tree/main/integrations/codex>

Auth: personal access token or OAuth.

## Install with a token

1. In Sotai open the user menu, then **API tokens**, and create a token (`write` to edit, `read` for questions).
2. Put it in the environment:

   ```bash
   export SOTAI_TOKEN=sotai_pat_...
   ```

3. Add the entry from `config.toml` in this folder to `~/.codex/config.toml`. For one project only, use `.codex/config.toml` in a trusted project. Codex sends the variable's value as a Bearer header.

   ```toml
   [mcp_servers.sotai]
   url = "https://your-sotai.example.com/mcp"
   bearer_token_env_var = "SOTAI_TOKEN"
   ```

4. Start Codex from the same shell, so it sees the variable, and ask: *Read the Release process page in Sotai, then create a page called Release notes under Engineering with the items that are done.*

## Install with OAuth

To sign in with your own account instead of a token, add the server by address and log in. This follows Codex's documentation and has not been run against Sotai.

```bash
codex mcp add sotai --url https://your-sotai.example.com/mcp
codex mcp login sotai
```

## Notes

The same ChatGPT account does not give you Sotai in the ChatGPT chat. That is a separate route with OAuth: see [../chatgpt](../chatgpt/README.md).
