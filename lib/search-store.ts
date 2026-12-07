import fs from 'node:fs/promises';
import path from 'node:path';
import type { ProductItem } from './catalog';

const SESSION_DIR = '/tmp/catalogord-sessions';
const EXCEL_DIR = '/tmp/catalogord-excel';
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

export interface StoredSearchSession {
  id: string;
  createdAt: number;
  products: ProductItem[];
  duplicatesRemoved: number;
  supermarkets: string[];
}

const globalStore = globalThis as unknown as {
  __catalogRdSessions?: Map<string, StoredSearchSession>;
};

function getMemoryMap(): Map<string, StoredSearchSession> {
  if (!globalStore.__catalogRdSessions) {
    globalStore.__catalogRdSessions = new Map();
  }
  return globalStore.__catalogRdSessions;
}

export function isValidSessionId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(id);
}

function getSafeSessionFile(id: string): string {
  if (!isValidSessionId(id)) {
    throw new Error('ID de sesión inválido');
  }
  const resolved = path.resolve(SESSION_DIR, `${id}.json`);
  if (!resolved.startsWith(SESSION_DIR + path.sep)) {
    throw new Error('Ruta de sesión fuera de directorio permitido');
  }
  return resolved;
}

export function getSafeExcelFile(id: string): string {
  if (!isValidSessionId(id)) {
    throw new Error('ID de archivo Excel inválido');
  }
  const resolved = path.resolve(EXCEL_DIR, `catalogo-supermercados-rd-${id}.xlsx`);
  if (!resolved.startsWith(EXCEL_DIR + path.sep)) {
    throw new Error('Ruta de Excel fuera de directorio permitido');
  }
  return resolved;
}

export async function saveSearchSession(session: StoredSearchSession): Promise<void> {
  const map = getMemoryMap();
  map.set(session.id, session);

  // Evict stale in-memory entries
  const now = Date.now();
  for (const [key, val] of map.entries()) {
    if (now - val.createdAt > MAX_AGE_MS) {
      map.delete(key);
    }
  }

  await fs.mkdir(SESSION_DIR, { recursive: true });
  const filePath = getSafeSessionFile(session.id);
  await fs.writeFile(filePath, JSON.stringify(session), 'utf8');
}

export async function loadSearchSession(id: string): Promise<StoredSearchSession | null> {
  if (!isValidSessionId(id)) return null;
  const map = getMemoryMap();
  const inMemory = map.get(id);
  if (inMemory) return inMemory;

  try {
    const filePath = getSafeSessionFile(id);
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw) as StoredSearchSession;
    map.set(id, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export async function ensureExcelDir(): Promise<void> {
  await fs.mkdir(EXCEL_DIR, { recursive: true });
}
