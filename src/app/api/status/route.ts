import { NextResponse } from 'next/server';
import { readEnv } from '@/lib/env';
import { getLlmConfig } from '@/lib/llm';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/status → which features are configured. Reports whether keys are
 * set, never their values.
 */
export function GET() {
  const llm = getLlmConfig();
  return NextResponse.json({
    search: { configured: Boolean(readEnv('BRIGHTDATA_API_KEY')) },
    research: {
      configured: Boolean(readEnv('BRIGHTDATA_API_KEY')) && llm.configured,
      model: llm.provider && llm.model ? `${llm.provider}/${llm.model}` : undefined,
      problem: readEnv('BRIGHTDATA_API_KEY') ? llm.problem : 'Set BRIGHTDATA_API_KEY in .env.local.',
    },
  });
}
