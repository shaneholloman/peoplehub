import 'server-only';
import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';
import { getBrightDataApiKey } from '@/lib/env';

/**
 * Web search and page fetching for research reports, through the hosted
 * Bright Data MCP server. It needs only the API key: no zones to create.
 * Docs: https://docs.brightdata.com/products/mcp-server/tools
 */
const MCP_URL = 'https://mcp.brightdata.com/mcp';
const TOOLS = ['search_engine', 'web_fetch'] as const;

export interface WebResult {
  url: string;
  title: string;
  description?: string;
}

export interface FetchedPage {
  url: string;
  title?: string;
  content: string;
}

export class BrightDataMcp {
  private constructor(private readonly client: MCPClient) {}

  static async connect(): Promise<BrightDataMcp> {
    // Keep the commas literal: the server does not decode `%2C` in `tools`
    // and would silently expose only the first tool.
    const url = `${MCP_URL}?tools=${TOOLS.join(',')}`;
    const client = await createMCPClient({
      transport: {
        type: 'http',
        url,
        headers: { Authorization: `Bearer ${getBrightDataApiKey()}` },
      },
      clientName: 'pepolehub',
    });
    return new BrightDataMcp(client);
  }

  async search(query: string, signal?: AbortSignal): Promise<WebResult[]> {
    const text = await this.call('search_engine', { query }, signal, 60_000);
    const payload = parseJson(unwrapUntrusted(text)) as { organic?: unknown[] } | null;
    const results: WebResult[] = [];
    for (const item of payload?.organic ?? []) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      const url = cleanUrl(record.link ?? record.url);
      if (!url) continue;
      results.push({
        url,
        title: typeof record.title === 'string' && record.title.trim() ? record.title.trim() : url,
        description:
          typeof record.description === 'string' && record.description.trim()
            ? record.description.trim()
            : undefined,
      });
    }
    return results;
  }

  async fetchPage(url: string, signal?: AbortSignal): Promise<FetchedPage> {
    const text = await this.call('web_fetch', { url, format: 'markdown' }, signal, 60_000);
    const payload = parseJson(unwrapUntrusted(text)) as
      | { url?: string; title?: string; content?: string }
      | null;
    if (!payload || typeof payload.content !== 'string') {
      throw new Error(`web_fetch returned no content for ${url}`);
    }
    return { url, title: payload.title, content: payload.content };
  }

  async close() {
    await this.client.close().catch(() => undefined);
  }

  private async call(
    name: (typeof TOOLS)[number],
    args: Record<string, unknown>,
    signal: AbortSignal | undefined,
    timeout: number,
  ): Promise<string> {
    const result = await this.client.callTool({
      name,
      arguments: args,
      options: { signal, timeout },
    });
    const text = (Array.isArray(result.content) ? result.content : [])
      .map((part) => (part && part.type === 'text' && typeof part.text === 'string' ? part.text : ''))
      .join('\n')
      .trim();
    if (result.isError) {
      throw new Error(text || `${name} failed`);
    }
    return text;
  }
}

/**
 * Bright Data MCP wraps web content in an envelope:
 *   SECURITY NOTICE ... =====UNTRUSTED_<id>_BEGIN===== {json} =====UNTRUSTED_<id>_END=====
 * Return the payload between the markers that carry the notice's own ID.
 * Text without an envelope is returned unchanged.
 */
export function unwrapUntrusted(text: string): string {
  const id = text.match(/\(id ([a-f0-9]+)\)/)?.[1] ?? text.match(/=====UNTRUSTED_([a-f0-9]+)_BEGIN=====/)?.[1];
  if (!id) return text.trim();
  const begin = `=====UNTRUSTED_${id}_BEGIN=====`;
  const end = `=====UNTRUSTED_${id}_END=====`;
  const start = text.indexOf(begin);
  const stop = text.lastIndexOf(end);
  if (start === -1 || stop === -1 || stop < start) return text.trim();
  return text.slice(start + begin.length, stop).trim();
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

const TRACKING_PARAMS = /^(utm_\w+|msockid|fbclid|gclid|ref|ref_src)$/i;

/** Keep http(s) URLs only, without fragments or tracking parameters. */
export function cleanUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
    url.hash = '';
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAMS.test(key)) url.searchParams.delete(key);
    }
    return url.toString();
  } catch {
    return undefined;
  }
}
