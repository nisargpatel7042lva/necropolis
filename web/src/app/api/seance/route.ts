import type { NextRequest } from 'next/server';
import { runSeance, SeanceError } from '@/lib/seance';

export async function GET(request: NextRequest) {
  const mint = request.nextUrl.searchParams.get('mint')?.trim() ?? '';
  try {
    return Response.json(await runSeance(mint));
  } catch (e) {
    const status = e instanceof SeanceError ? e.status : 500;
    return Response.json({ error: (e as Error).message }, { status });
  }
}
