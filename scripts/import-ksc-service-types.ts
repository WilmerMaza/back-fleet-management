/**
 * Carga el catálogo de tipos de servicio de Lubricantes KSC desde Siigo.
 *
 * Importa campos del contrato 05 (`code`, `name`, `category`, `status`, `salePrice`).
 * Precio Siigo → `salePrice` (DT-04 desbloqueado). 0 o vacío → null.
 *
 * Uso:
 *   npx tsx scripts/import-ksc-service-types.ts [--dry-run]
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { PrismaClient, type EntityStatus } from '@prisma/client';

const BUSINESS_ID = 'c43f8aa0-8748-473c-a658-0aee949d4a35';
const ACTOR_USER_ID = '39438208-e798-4aa1-9d45-bb48c5508fe1';
const DEFAULT_CATEGORY = 'TALLER';

const DATA_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  'data',
  'ksc-servicios-2026-12-05.json',
);

interface SourceRow {
  type: string;
  name: string;
  unit: string;
  price: number;
  tax: string;
  stock: number;
  status: string;
}

interface MappedService {
  code: string;
  name: string;
  category: string;
  status: EntityStatus;
  /** Solo informativo (no se escribe en BD). */
  sourcePrice: number;
  sourceTax: string;
}

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '');
}

/** Genera código UPPER_SNAKE ≤ 60 chars a partir del nombre. */
function codeFromName(name: string): string {
  const base = stripDiacritics(name)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  return (base || 'SERVICIO').slice(0, 60);
}

function normalizeNameKey(name: string): string {
  return stripDiacritics(name).trim().toUpperCase().replace(/\s+/g, ' ');
}

function mapRows(rows: SourceRow[]): { mapped: MappedService[]; skipped: { name: string; reason: string }[] } {
  const byName = new Map<string, SourceRow>();
  const skipped: { name: string; reason: string }[] = [];

  for (const row of rows) {
    if (!/^servicio$/i.test(row.type.trim())) {
      skipped.push({ name: row.name, reason: `tipo no servicio: ${row.type}` });
      continue;
    }
    const key = normalizeNameKey(row.name);
    if (!key) {
      skipped.push({ name: row.name || '(vacío)', reason: 'sin nombre' });
      continue;
    }
    const prev = byName.get(key);
    if (!prev) {
      byName.set(key, row);
      continue;
    }
    // Duplicado en Excel (p. ej. ENGRASE): conservar el de mayor precio.
    if ((row.price ?? 0) > (prev.price ?? 0)) {
      byName.set(key, row);
      skipped.push({ name: prev.name, reason: 'duplicado en archivo (menor precio)' });
    } else {
      skipped.push({ name: row.name, reason: 'duplicado en archivo' });
    }
  }

  const usedCodes = new Set<string>();
  const mapped: MappedService[] = [];
  for (const row of byName.values()) {
    let code = codeFromName(row.name);
    if (usedCodes.has(code)) {
      let n = 2;
      while (usedCodes.has(`${code.slice(0, 57)}_${n}`)) n += 1;
      code = `${code.slice(0, 57)}_${n}`;
    }
    usedCodes.add(code);
    mapped.push({
      code,
      name: row.name.trim().slice(0, 180),
      category: DEFAULT_CATEGORY,
      status: /^active$/i.test(row.status) ? 'ACTIVE' : 'INACTIVE',
      sourcePrice: Number(row.price) || 0,
      sourceTax: row.tax?.trim() || '',
    });
  }

  return { mapped, skipped };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as SourceRow[];
  const prisma = new PrismaClient();

  try {
    const business = await prisma.business.findUnique({ where: { id: BUSINESS_ID } });
    if (!business) throw new Error(`Negocio no encontrado: ${BUSINESS_ID}`);

    console.log(`Negocio: ${business.name} (${business.id})`);
    console.log(`Fuente: ${DATA_FILE} (${raw.length} filas)`);
    console.log(dryRun ? 'Modo: DRY-RUN' : 'Modo: WRITE');

    const existing = await prisma.serviceType.findMany({
      where: { businessId: BUSINESS_ID },
      select: { id: true, code: true, name: true },
    });
    const existingCodes = new Set(existing.map((e) => e.code.toUpperCase()));
    const existingNames = new Set(existing.map((e) => normalizeNameKey(e.name)));
    console.log(`Tipos ya en BD: ${existing.length}`);

    const { mapped, skipped } = mapRows(raw);
    const toCreate: MappedService[] = [];
    for (const item of mapped) {
      if (existingCodes.has(item.code) || existingNames.has(normalizeNameKey(item.name))) {
        skipped.push({ name: item.name, reason: 'ya existe en BD' });
        continue;
      }
      toCreate.push(item);
    }

    console.log(`A crear: ${toCreate.length}`);
    console.log(`Omitidos: ${skipped.length}`, skipped);
    console.log(
      'Precios Siigo (referencia, no BD):',
      [...mapped].map((m) => ({ code: m.code, name: m.name, price: m.sourcePrice, tax: m.sourceTax })),
    );

    if (dryRun) return;

    for (const item of toCreate) {
      await prisma.serviceType.create({
        data: {
          id: randomUUID(),
          businessId: BUSINESS_ID,
          code: item.code,
          name: item.name,
          category: item.category,
          status: item.status,
          salePrice: item.sourcePrice > 0 ? item.sourcePrice.toFixed(2) : null,
          createdBy: ACTOR_USER_ID,
          updatedBy: ACTOR_USER_ID,
        },
      });
      console.log(`+ ${item.code} — ${item.name} ($${item.sourcePrice})`);
    }

    const total = await prisma.serviceType.count({ where: { businessId: BUSINESS_ID } });
    console.log(`Listo. Total tipos de servicio del negocio: ${total}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
