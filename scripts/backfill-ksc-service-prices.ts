/**
 * Rellena `salePrice` de tipos de servicio KSC desde el JSON Siigo.
 *
 * Empareja por nombre normalizado (sin acentos, mayúsculas).
 * Uso: npx tsx scripts/backfill-ksc-service-prices.ts [--dry-run]
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const BUSINESS_ID = 'c43f8aa0-8748-473c-a658-0aee949d4a35';
const DATA_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  'data',
  'ksc-servicios-2026-12-05.json',
);

interface SourceRow {
  name: string;
  price: number;
}

function stripDiacritics(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '');
}

function nameKey(name: string): string {
  return stripDiacritics(name).trim().toUpperCase().replace(/\s+/g, ' ');
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as SourceRow[];
  const priceByName = new Map<string, number>();
  for (const row of raw) {
    const key = nameKey(row.name);
    const prev = priceByName.get(key) ?? 0;
    if ((row.price ?? 0) >= prev) {
      priceByName.set(key, row.price ?? 0);
    }
  }

  const prisma = new PrismaClient();
  try {
    const types = await prisma.serviceType.findMany({ where: { businessId: BUSINESS_ID } });
    console.log(dryRun ? 'DRY-RUN' : 'WRITE', `tipos=${types.length}`);
    let updated = 0;
    for (const row of types) {
      const price = priceByName.get(nameKey(row.name));
      if (price == null) {
        console.log(`? sin match: ${row.code} ${row.name}`);
        continue;
      }
      const salePrice = price > 0 ? price.toFixed(2) : null;
      console.log(`→ ${row.code}: ${row.salePrice?.toString() ?? 'null'} → ${salePrice}`);
      if (!dryRun) {
        await prisma.serviceType.update({
          where: { id: row.id },
          data: { salePrice },
        });
      }
      updated += 1;
    }
    console.log(`Actualizados: ${updated}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
