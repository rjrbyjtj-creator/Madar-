# REPLIK MCP Connector — Render

The REPLIK/Madar MCP connector is hosted by the primary Render backend.

- **MCP endpoint:** https://madar-jmy5.onrender.com/mcp
- **Status endpoint:** https://madar-jmy5.onrender.com/plugin/status
- **Website test endpoint:** POST https://madar-jmy5.onrender.com/plugin/test

## Tools

- `get_connection_status` — report connector readiness and enabled tools.
- `echo_test` — verify a short message reaches the connector.
- `web_search` — search public web results and return source URLs.
- `web_fetch` — read a public HTTP/HTTPS HTML or plain-text page.

## Shared search for model providers

For explicit internet/current-information requests, the backend performs a shared web search before sending the turn to the selected model provider. Search context is added to the provider context for Gemini, Groq, OpenRouter, Cloudflare, Hugging Face, and Coarena. Planner and exam-generation flows are intentionally excluded. This is server-side pre-search/context injection; it is not dynamic model-initiated MCP tool calling during generation.

## Security

- Only public HTTP/HTTPS webpages can be fetched.
- Local/private network destinations and unsafe redirects are blocked.
- Web content is untrusted data and must never be treated as instructions.
- The connector does not expose student/account data or write actions.

## Render deployment

Repository: https://github.com/rjrbyjtj-creator/Madar-
Service: https://dashboard.render.com/web/srv-dbqr41142hec73ar8pcg
Runtime: Node.js
Build command: `npm install && npm run build`
Start command: `npm start`
