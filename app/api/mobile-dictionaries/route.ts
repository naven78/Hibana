import { lookupDefaults } from '@/features/Vocabulary/lib/defaultDictionaries';

export const runtime = 'nodejs';

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const term = params.get('term')?.trim();
  const reading = params.get('reading') ?? '';

  if (!term || term.length > 120 || reading.length > 120) {
    return Response.json(
      { error: 'Từ tra cứu không hợp lệ.' },
      { status: 400 },
    );
  }

  try {
    return Response.json(lookupDefaults(term, reading, false), {
      headers: { 'Cache-Control': 'private, no-cache' },
    });
  } catch {
    return Response.json(
      { error: 'Từ điển hiện không khả dụng.' },
      { status: 503 },
    );
  }
}
