import crypto from 'node:crypto';
import http from 'node:http';
import readline from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import type { JsonRpcRequest, PsccMcpServer } from './server.ts';

/**
 * Start MCP over stdio (newline-delimited JSON-RPC 2.0).
 * Default transport for local AI CLIs (Claude Code / Codex / Gemini CLI) — opens zero network sockets.
 */
export function attachStdioMcpTransport(
  server: PsccMcpServer,
  input: Readable = process.stdin,
  output: Writable = process.stdout,
): { close: () => void } {
  const rl = readline.createInterface({ input, crlfDelay: Infinity });

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: JsonRpcRequest;
    try {
      parsed = JSON.parse(trimmed) as JsonRpcRequest;
    } catch {
      const errResp = {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' },
      };
      output.write(`${JSON.stringify(errResp)}\n`);
      return;
    }

    const reply = server.handleRequest(parsed);
    if (reply !== null) {
      output.write(`${JSON.stringify(reply)}\n`);
    }
  });

  return {
    close: () => {
      rl.close();
    },
  };
}

export interface LocalHttpMcpOptions {
  readonly port: number;
  /** Optional bearer token (supplied via env var `THINKTANK_PSCC_MCP_TOKEN`, never stored in Status/repo). */
  readonly authToken?: string;
}

export interface RunningLocalHttpMcp {
  readonly host: '127.0.0.1';
  readonly port: number;
  readonly url: string;
  close(): Promise<void>;
}

const ALLOWED_HOST_RE = /^(127\.0\.0\.1|localhost)(:\d+)?$/i;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function isTokenMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Start MCP over Streamable HTTP bound STRICTLY to `127.0.0.1` (never exposed externally).
 * Enforces Host header check (prevents DNS rebinding) and optional Bearer token auth.
 */
export function startLocalHttpMcpServer(
  server: PsccMcpServer,
  options: LocalHttpMcpOptions,
): Promise<RunningLocalHttpMcp> {
  const authToken = options.authToken?.trim() || undefined;

  const httpServer = http.createServer((req, res) => {
    // 1. Reject DNS rebinding / non-localhost Host headers
    const hostHeader = req.headers.host ?? '';
    if (!ALLOWED_HOST_RE.test(hostHeader)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Forbidden Host header (localhost only)' }));
      return;
    }

    // 2. Endpoint check
    const reqUrl = req.url ?? '/';
    if (reqUrl !== '/mcp') {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not Found (use POST /mcp)' }));
      return;
    }

    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'application/json', Allow: 'POST' });
      res.end(JSON.stringify({ error: 'Method Not Allowed (use POST)' }));
      return;
    }

    // 3. Optional Bearer token auth (if configured via env var)
    if (authToken) {
      const authHeader = req.headers.authorization ?? '';
      const match = /^Bearer\s+(.+)$/i.exec(authHeader);
      if (!match || !isTokenMatch(authToken, match[1])) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized' }));
        return;
      }
    }

    // 4. Read body with size guard
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        aborted = true;
        res.writeHead(413, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Payload Too Large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      const bodyStr = Buffer.concat(chunks).toString('utf8');
      let rpcReq: JsonRpcRequest;
      try {
        rpcReq = JSON.parse(bodyStr) as JsonRpcRequest;
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            jsonrpc: '2.0',
            id: null,
            error: { code: -32700, message: 'Parse error' },
          }),
        );
        return;
      }

      const reply = server.handleRequest(rpcReq);
      if (reply === null) {
        res.writeHead(202);
        res.end();
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(reply));
    });
  });

  return new Promise<RunningLocalHttpMcp>((resolve, reject) => {
    httpServer.once('error', reject);
    // Bind strictly to IPv4 loopback 127.0.0.1
    httpServer.listen(options.port, '127.0.0.1', () => {
      httpServer.off('error', reject);
      const addr = httpServer.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : options.port;
      resolve({
        host: '127.0.0.1',
        port: actualPort,
        url: `http://127.0.0.1:${actualPort}/mcp`,
        close: () =>
          new Promise<void>((resClose, rejClose) => {
            httpServer.close((err) => (err ? rejClose(err) : resClose()));
          }),
      });
    });
  });
}
