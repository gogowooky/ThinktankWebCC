import { VaultBoundaryError } from '../vault/boundary.ts';
import { FsVault } from '../vault/fsVault.ts';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MCP_SERVER_INFO = {
  name: 'thinktank-pscc',
  version: '0.1.0-stage1',
} as const;

export interface JsonRpcRequest {
  readonly jsonrpc: '2.0';
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result?: unknown;
  readonly error?: { readonly code: number; readonly message: string; readonly data?: unknown };
}

export interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

export const PSCC_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'vault_search',
    description: 'ローカルVault内のThinkをタイトル・キーワード・本文で検索する（Vault外は検索不可）。',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '空白区切りのAND検索語（省略時は全件一覧）' },
        category: { type: 'string', description: 'カテゴリ絞り込み（memo / project / aiview 等）' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: '最大件数（既定50、上限200）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'vault_read',
    description: 'ローカルVault内の指定Think（.md）を読む。Vault外パス・パストラバーサルは拒否される。',
    inputSchema: {
      type: 'object',
      properties: {
        thinkid: { type: 'string', description: 'ThinkID（^[A-Za-z0-9_-]{1,200}$）' },
      },
      required: ['thinkid'],
      additionalProperties: false,
    },
  },
  {
    name: 'vault_create',
    description: 'ローカルVault内に新しいThink（.md）を作成する（既存IDの上書きは不可・版保存不要）。',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Thinkのタイトル' },
        body: { type: 'string', description: 'Markdown本文' },
        category: { type: 'string', description: 'カテゴリ（既定 memo）' },
        keywords: { type: 'string', description: 'キーワードCSV（任意）' },
        relatedIds: { type: 'string', description: '関連ThinkID CSV（任意）' },
        thinkid: { type: 'string', description: '明示指定するThinkID（省略時は yyyy-MM-dd-HHmmss を自動採番）' },
      },
      required: ['title', 'body'],
      additionalProperties: false,
    },
  },
  {
    name: 'vault_update',
    description:
      '既存のThink（.md）を更新する。書き換える前に必ず直前の版を trash/<thinkid>.mcp-before-update-<日時>.md に保存する。',
    inputSchema: {
      type: 'object',
      properties: {
        thinkid: { type: 'string', description: '更新対象のThinkID' },
        title: { type: 'string', description: '新しいタイトル（省略時は維持）' },
        body: { type: 'string', description: '新しいMarkdown本文（省略時は維持）' },
        category: { type: 'string', description: '新しいカテゴリ（省略時は維持）' },
        keywords: { type: 'string', description: '新しいキーワードCSV（省略時は維持）' },
        relatedIds: { type: 'string', description: '新しい関連ThinkID CSV（省略時は維持）' },
        expectedUpdatedAt: {
          type: 'string',
          description: '楽観ロック用の期待updatedAt（ISO文字列）。一致しない場合はVERSION_CONFLICTで拒否。',
        },
      },
      required: ['thinkid'],
      additionalProperties: false,
    },
  },
  {
    name: 'vault_list_versions',
    description: '指定Thinkについて書き換え前に退避された過去版（trash/内）の一覧を返す。',
    inputSchema: {
      type: 'object',
      properties: {
        thinkid: { type: 'string', description: '対象のThinkID' },
      },
      required: ['thinkid'],
      additionalProperties: false,
    },
  },
];

function toolSuccess(payload: unknown): { content: [{ type: 'text'; text: string }]; isError: false } {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    isError: false,
  };
}

function toolError(code: string, message: string): { content: [{ type: 'text'; text: string }]; isError: true } {
  return {
    content: [{ type: 'text', text: JSON.stringify({ error: { code, message } }, null, 2) }],
    isError: true,
  };
}

function optionalString(obj: Record<string, unknown>, key: string): string | undefined {
  const v = obj[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') {
    throw new VaultBoundaryError('INVALID_THINK_ID', `Argument "${key}" must be a string`);
  }
  return v;
}

/**
 * ThinktankPSCC Stage 1 MCP JSON-RPC 2.0 Server (protocol 2024-11-05).
 * Strictly confined to the opened local Vault via `FsVault` + `boundary.ts`.
 */
export class PsccMcpServer {
  readonly vault: FsVault;

  constructor(vault: FsVault) {
    this.vault = vault;
  }

  handleRequest(req: JsonRpcRequest): JsonRpcResponse | null {
    if (!req || req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
      return {
        jsonrpc: '2.0',
        id: req?.id ?? null,
        error: { code: -32600, message: 'Invalid Request' },
      };
    }

    // Notifications (no `id`) receive no response per JSON-RPC 2.0
    const isNotification = req.id === undefined;

    switch (req.method) {
      case 'initialize': {
        if (isNotification) return null;
        return {
          jsonrpc: '2.0',
          id: req.id ?? null,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: MCP_SERVER_INFO,
          },
        };
      }
      case 'notifications/initialized': {
        return null;
      }
      case 'ping': {
        if (isNotification) return null;
        return { jsonrpc: '2.0', id: req.id ?? null, result: {} };
      }
      case 'tools/list': {
        if (isNotification) return null;
        return {
          jsonrpc: '2.0',
          id: req.id ?? null,
          result: { tools: PSCC_MCP_TOOLS },
        };
      }
      case 'tools/call': {
        if (isNotification) return null;
        const params = (req.params ?? {}) as Record<string, unknown>;
        const name = typeof params.name === 'string' ? params.name : '';
        const args =
          params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
            ? (params.arguments as Record<string, unknown>)
            : {};
        return {
          jsonrpc: '2.0',
          id: req.id ?? null,
          result: this.invokeTool(name, args),
        };
      }
      default: {
        if (isNotification) return null;
        return {
          jsonrpc: '2.0',
          id: req.id ?? null,
          error: { code: -32601, message: `Method not found: ${req.method}` },
        };
      }
    }
  }

  invokeTool(name: string, args: Record<string, unknown>) {
    try {
      switch (name) {
        case 'vault_search': {
          const query = optionalString(args, 'query');
          const category = optionalString(args, 'category');
          const limit = typeof args.limit === 'number' ? args.limit : undefined;
          const res = this.vault.searchThinks({ query, category, limit });
          return toolSuccess(res);
        }
        case 'vault_read': {
          const thinkid = optionalString(args, 'thinkid');
          if (!thinkid) return toolError('MISSING_ARGUMENT', 'thinkid is required');
          const doc = this.vault.readThink(thinkid);
          return toolSuccess(doc);
        }
        case 'vault_create': {
          const title = optionalString(args, 'title');
          const body = optionalString(args, 'body');
          if (title === undefined || body === undefined) {
            return toolError('MISSING_ARGUMENT', 'title and body are required');
          }
          const created = this.vault.createThink({
            title,
            body,
            category: optionalString(args, 'category'),
            keywords: optionalString(args, 'keywords') ?? null,
            relatedIds: optionalString(args, 'relatedIds') ?? null,
            thinkid: optionalString(args, 'thinkid'),
          });
          return toolSuccess(created);
        }
        case 'vault_update': {
          const thinkid = optionalString(args, 'thinkid');
          if (!thinkid) return toolError('MISSING_ARGUMENT', 'thinkid is required');
          const updated = this.vault.updateThink({
            thinkid,
            title: optionalString(args, 'title'),
            body: optionalString(args, 'body'),
            category: optionalString(args, 'category'),
            keywords: args.keywords === null ? null : optionalString(args, 'keywords'),
            relatedIds: args.relatedIds === null ? null : optionalString(args, 'relatedIds'),
            expectedUpdatedAt: optionalString(args, 'expectedUpdatedAt'),
            backupReason: 'mcp-before-update',
          });
          return toolSuccess(updated);
        }
        case 'vault_list_versions': {
          const thinkid = optionalString(args, 'thinkid');
          if (!thinkid) return toolError('MISSING_ARGUMENT', 'thinkid is required');
          const versions = this.vault.listVersions(thinkid);
          return toolSuccess({ thinkid, count: versions.length, versions });
        }
        default:
          return toolError('UNKNOWN_TOOL', `Unknown tool "${name}"`);
      }
    } catch (err) {
      if (err instanceof VaultBoundaryError) {
        return toolError(err.code, err.message);
      }
      return toolError('INTERNAL_ERROR', err instanceof Error ? err.message : String(err));
    }
  }
}
