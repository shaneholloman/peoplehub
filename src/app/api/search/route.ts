import { NextResponse } from 'next/server';
import { z } from 'zod';
import { MAX_LIMIT, MAX_QUERY_LENGTH, searchPeople } from '@/lib/brightdata/business-search';
import { errorResponse } from '@/lib/http';

export const runtime = 'nodejs';

const BodySchema = z.object({
  query: z
    .string()
    .trim()
    .min(2, 'Type at least 2 characters.')
    .max(MAX_QUERY_LENGTH, `Keep the query under ${MAX_QUERY_LENGTH} characters.`),
  mode: z.enum(['instant', 'smart']).default('smart'),
  limit: z.number().int().min(1).max(MAX_LIMIT.instant).optional(),
});

/** POST /api/search  { query, mode?, limit? } → people matching a plain-language query. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Send a JSON body like {"query": "..."}.' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid request.' }, { status: 400 });
  }

  try {
    const result = await searchPeople(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return errorResponse(error, 'search');
  }
}
