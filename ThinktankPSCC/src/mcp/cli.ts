#!/usr/bin/env node
/**
 * ThinktankPSCC Stage 1 MCP Server CLI
 *
 * Usage (stdio — default for AI CLIs such as Claude Code / Codex / Gemini CLI):
 *   node --experimental-strip-types src/mcp/cli.ts --vault /path/to/vault
 *
 * Usage (localhost-only HTTP on 127.0.0.1):
 *   THINKTANK_PSCC_MCP_TOKEN=<ephemeral-secret> \
 *     node --experimental-strip-types src/mcp/cli.ts --vault /path/to/vault --http --port 47831
 */
import { initLocalVault } from '../vault/boundary.ts';
import { FsVault } from '../vault/fsVault.ts';
import { PsccMcpServer } from './server.ts';
import { attachStdioMcpTransport, startLocalHttpMcpServer } from './transports.ts';

function parseArgs(argv: readonly string[]) {
  const opts: { vault?: string; http: boolean; port: number; init: boolean } = {
    http: false,
    port: 47831,
    init: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--vault' && argv[i + 1]) {
      opts.vault = argv[++i];
    } else if (arg === '--http') {
      opts.http = true;
    } else if (arg === '--port' && argv[i + 1]) {
      opts.port = Number(argv[++i]);
    } else if (arg === '--init') {
      opts.init = true;
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const vaultPath = opts.vault ?? process.env.THINKTANK_PSCC_VAULT;
  if (!vaultPath) {
    process.stderr.write(
      'Error: --vault <dir> (or THINKTANK_PSCC_VAULT env var) is required.\n',
    );
    process.exit(2);
  }

  if (opts.init) {
    initLocalVault(vaultPath);
  }

  const vault = new FsVault(vaultPath);
  const mcpServer = new PsccMcpServer(vault);

  if (opts.http) {
    const token = process.env.THINKTANK_PSCC_MCP_TOKEN;
    const running = await startLocalHttpMcpServer(mcpServer, {
      port: opts.port,
      authToken: token,
    });
    process.stderr.write(
      `[thinktank-pscc-mcp] Listening on ${running.url} (vault=${vault.layout.root}, auth=${token ? 'bearer-env' : 'none'})\n`,
    );
    process.on('SIGINT', () => {
      void running.close().finally(() => process.exit(0));
    });
    process.on('SIGTERM', () => {
      void running.close().finally(() => process.exit(0));
    });
    return;
  }

  attachStdioMcpTransport(mcpServer);
}

main().catch((err) => {
  process.stderr.write(`[thinktank-pscc-mcp] Fatal: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
