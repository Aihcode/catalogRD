import fs from 'node:fs/promises';
import { NextRequest, NextResponse } from 'next/server';
import { getSafeExcelFile, isValidSessionId } from '@/lib/search-store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') || '';
  const rawName = req.nextUrl.searchParams.get('name') || '';

  if (!isValidSessionId(id)) {
    return NextResponse.json({ error: 'Archivo inválido' }, { status: 400 });
  }

  const safeName =
    rawName.replace(/[^a-zA-Z0-9._-]/g, '') ||
    `catalogo-supermercados-rd-${id}.xlsx`;

  try {
    const filePath = getSafeExcelFile(id);
    const fileBuffer = await fs.readFile(filePath);

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${safeName}"`,
        'Content-Length': String(fileBuffer.byteLength),
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Archivo Excel no encontrado o expirado.' },
      { status: 404 }
    );
  }
}
