const MCP_ENDPOINT = process.env.REPLIK_MCP_SERVER_URL?.trim() ||
  "https://madar-railway-production-04ec2fc5.up.railway.app/mcp";
export const REPLIK_MCP_TOOL_PREFIX = "replik_mcp_";

type McpToolDefinition = {
  name: string;
  title?: string;
  description?: string;
  inputSchema: Record<string, unknown>;
};

type McpRpcEnvelope = {
  jsonrpc?: string;
  id?: string | number | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string };
};

let rpcId = 0;
let cachedTools: { expiresAt: number; tools: McpToolDefinition[] } | null = null;
let cachedHandshakeAt = 0;

async function sendMcpRequest(
  method: string,
  params: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  const id = ++rpcId;
  try {
    const response = await fetch(MCP_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-11-25",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error("MCP endpoint returned HTTP " + response.status + ".");
    }
    const payload = await response.json() as McpRpcEnvelope;
    if (payload.jsonrpc !== "2.0" || payload.id !== id) {
      throw new Error("MCP server returned an invalid JSON-RPC envelope.");
    }
    if (payload.error) {
      throw new Error(payload.error.message || "MCP request failed.");
    }
    if (!payload.result || typeof payload.result !== "object") {
      throw new Error("MCP server returned an empty result.");
    }
    return payload.result;
  } finally {
    clearTimeout(timeout);
  }
}

async function ensureMcpHandshake(): Promise<void> {
  if (Date.now() - cachedHandshakeAt < 60_000) return;
  await sendMcpRequest("initialize", {
    protocolVersion: "2025-11-25",
    capabilities: {},
    clientInfo: { name: "REPLIK Gemini Tool Bridge", version: "0.4.2" },
  });
  cachedHandshakeAt = Date.now();
}

export async function getReplikMcpFunctionDeclarations(): Promise<Array<Record<string, unknown>>> {
  if (cachedTools && cachedTools.expiresAt > Date.now()) {
    return cachedTools.tools.map((tool) => ({
      name: REPLIK_MCP_TOOL_PREFIX + tool.name,
      description: "[MCP] " + (tool.description || tool.title || tool.name),
      parametersJsonSchema: tool.inputSchema,
    }));
  }

  await ensureMcpHandshake();
  const result = await sendMcpRequest("tools/list");
  const rawTools = Array.isArray(result.tools) ? result.tools : [];
  const tools: McpToolDefinition[] = rawTools.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as Record<string, unknown>;
    if (typeof candidate.name !== "string" ||
        !/^[a-zA-Z0-9_]{1,64}$/.test(candidate.name) ||
        !candidate.inputSchema || typeof candidate.inputSchema !== "object" ||
        Array.isArray(candidate.inputSchema)) return [];
    return [{
      name: candidate.name,
      title: typeof candidate.title === "string" ? candidate.title.slice(0, 120) : undefined,
      description: typeof candidate.description === "string" ? candidate.description.slice(0, 1000) : undefined,
      inputSchema: candidate.inputSchema as Record<string, unknown>,
    }];
  });

  // Only expose the connector's read-only educational and diagnostic tools.
  const allowedNames = new Set([
    "get_connection_status",
    "echo_test",
    "calculate_quadratic_roots",
    "compute_statistics",
    "convert_learning_units",
  ]);
  const allowed = tools.filter((tool) => allowedNames.has(tool.name));
  cachedTools = { expiresAt: Date.now() + 30_000, tools: allowed };
  return allowed.map((tool) => ({
    name: REPLIK_MCP_TOOL_PREFIX + tool.name,
    description: "[MCP] " + (tool.description || tool.title || tool.name),
    parametersJsonSchema: tool.inputSchema,
  }));
}

export async function callReplikMcpTool(
  functionName: string,
  argumentsValue: unknown,
): Promise<{ content: unknown[]; isError?: boolean }> {
  if (!functionName.startsWith(REPLIK_MCP_TOOL_PREFIX)) {
    throw new Error("Unknown REPLIK MCP tool.");
  }
  const name = functionName.slice(REPLIK_MCP_TOOL_PREFIX.length);
  const allowed = new Set([
    "get_connection_status",
    "echo_test",
    "calculate_quadratic_roots",
    "compute_statistics",
    "convert_learning_units",
  ]);
  if (!allowed.has(name)) throw new Error("This MCP tool is not allowlisted.");

  const result = await sendMcpRequest("tools/call", {
    name,
    arguments: argumentsValue && typeof argumentsValue === "object" && !Array.isArray(argumentsValue)
      ? argumentsValue
      : {},
  });
  const content = Array.isArray(result.content) ? result.content.slice(0, 12) : [];
  return {
    content,
    ...(result.isError === true ? { isError: true } : {}),
  };
}

export function resetReplikMcpCacheForTests(): void {
  cachedTools = null;
  cachedHandshakeAt = 0;
  rpcId = 0;
}
