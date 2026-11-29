import { NextResponse } from 'next/server';
import { getPersonById } from '@/lib/brightdata/business-search';
import { errorResponse } from '@/lib/http';
import { isValidPersonId } from '@/lib/people/id';

export const runtime = 'nodejs';

/** GET /api/people/{id} → one profile by its identifier. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id: rawId } = await context.params;
  const id = decodeURIComponent(rawId).trim();
  if (!isValidPersonId(id)) {
    return NextResponse.json({ error: 'Invalid profile ID.' }, { status: 400 });
  }

  try {
    const person = await getPersonById(id);
    if (!person) {
      return NextResponse.json({ error: 'No profile found for this ID.' }, { status: 404 });
    }
    return NextResponse.json({ person });
  } catch (error) {
    return errorResponse(error, 'people');
  }
}
