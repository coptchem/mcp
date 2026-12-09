import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

/** Development transport: Claude Code launches the process and speaks JSON-RPC over stdio. */
export async function runStdio(server: McpServer): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // stdout belongs to the protocol; diagnostics go to stderr.
  console.error(`[${new Date().toISOString()}] MCP server ready on stdio`);
}
