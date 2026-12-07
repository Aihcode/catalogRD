import { NextRequest, NextResponse } from 'next/server';
import { isValidSessionId } from '@/lib/search-store';

const activeControllers = globalThis as unknown as {
  __catalogRdAbortControllers?: Map<string, AbortController>;
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { searchId?: unknown };
    const searchId = typeof body.searchId === 'string' ? body.searchId : '';
    if (!isValidSessionId(searchId)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const ctrl = activeControllers.__catalogRdAbortControllers?.get(searchId);
    if (ctrl) {
      ctrl.abort();
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
