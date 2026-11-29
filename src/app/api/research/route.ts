import { NextResponse } from 'next/server';
import { z } from 'zod';
import { BusinessSearchError, getPersonById } from '@/lib/brightdata/business-search';
import { BrightDataMcp } from '@/lib/brightdata/mcp';
import { MissingConfigError } from '@/lib/env';
import { errorResponse } from '@/lib/http';
import { getLanguageModel } from '@/lib/llm';
import { isValidPersonId } from '@/lib/people/id';
import { encodeEvent, type ResearchEvent } from '@/lib/research/events';
import { runResearch } from '@/lib/research/pipeline';

export const runtime = 'nodejs';
// A report takes 30-90 seconds: search, fetch, analyze and write.
export const maxDuration = 300;

const BodySchema = z.object({ personId: z.string().trim().refine(isValidPersonId, 'Invalid profile ID.') });

/**
 * POST /api/research  { personId } → a server-sent event stream of
 * ResearchEvents ending in a `done` or `error` event.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Send a JSON body like {"personId": "..."}.' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request.' }, { status: 400 });
  }

  // Fail fast, before opening a stream, when the LLM is not configured.
  let llm: ReturnType<typeof getLanguageModel>;
  try {
    llm = getLanguageModel();
  } catch (error) {
    return errorResponse(error, 'research');
  }

  const { personId } = parsed.data;
  const signal = request.signal;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const emit = (event: ResearchEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(encodeEvent(event)));
        } catch {
          closed = true;
        }
      };

      let mcp: BrightDataMcp | undefined;
      try {
        mcp = await BrightDataMcp.connect();
        await runResearch(
          personId,
          {
            lookup: (id) => getPersonById(id),
            web: mcp,
            model: llm.model,
            modelLabel: `${llm.config.provider}/${llm.config.model}`,
          },
          emit,
          signal,
        );
      } catch (error) {
        if (!signal.aborted) {
          console.error('[research]', error);
          const message =
            error instanceof BusinessSearchError
              ? error.userMessage
              : error instanceof MissingConfigError
                ? error.message
                : `Research failed: ${error instanceof Error ? error.message : String(error)}`;
          emit({ type: 'error', message });
        }
      } finally {
        await mcp?.close();
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Already closed by a client disconnect.
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
