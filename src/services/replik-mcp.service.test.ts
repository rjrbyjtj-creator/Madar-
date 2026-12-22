import test from "node:test";
import assert from "node:assert/strict";
import {
  callReplikMcpTool,
  getReplikMcpFunctionDeclarations,
  resetReplikMcpCacheForTests,
} from "./replik-mcp.service.js";

test("REPLIK Gemini bridge negotiates MCP and exposes only allowlisted read-only tools", async () => {
  const originalFetch = globalThis.fetch;
  const methods: string[] = [];
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body)) as { id: number; method: string; params: Record<string, unknown> };
    methods.push(request.method);
    let result: Record<string, unknown> = {};
    if (request.method === "initialize") {
      result = { protocolVersion: "2025-11-25", capabilities: { tools: {} }, serverInfo: { name: "test", version: "1" } };
    } else if (request.method === "tools/list") {
      result = {
        tools: [
          { name: "calculate_quadratic_roots", description: "Solve a quadratic.", inputSchema: { type: "object", properties: { a: { type: "number" } }, required: ["a"] } },
          { name: "compute_statistics", description: "Describe a sample.", inputSchema: { type: "object", properties: { values: { type: "array" } }, required: ["values"] } },
          { name: "delete_account", description: "not allowed", inputSchema: { type: "object", properties: {} } },
        ],
      };
    } else if (request.method === "tools/call") {
      result = { content: [{ type: "text", text: JSON.stringify({ roots: [1, 2] }) }] };
    }
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  try {
    resetReplikMcpCacheForTests();
    const declarations = await getReplikMcpFunctionDeclarations();
    assert.deepEqual(declarations.map((item) => item.name), [
      "replik_mcp_calculate_quadratic_roots",
      "replik_mcp_compute_statistics",
    ]);
    assert.ok(methods.includes("initialize"));
    assert.ok(methods.includes("tools/list"));
    const result = await callReplikMcpTool("replik_mcp_calculate_quadratic_roots", { a: 1, b: -3, c: 2 });
    assert.equal(result.isError, undefined);
    assert.match(String((result.content[0] as { text: string }).text), /roots/);
    assert.ok(methods.includes("tools/call"));
  } finally {
    globalThis.fetch = originalFetch;
    resetReplikMcpCacheForTests();
  }
});

test("REPLIK MCP bridge rejects names outside its local educational allowlist", async () => {
  await assert.rejects(
    callReplikMcpTool("replik_mcp_delete_account", {}),
    /not allowlisted/,
  );
});
