/**
 * Carga masiva de clientes (terceros Siigo) para el negocio Lubricantes KSC.
 *
 * Lee `scripts/data/ksc-terceros-*.json`, mapea PERSON/COMPANY y crea filas
 * idempotentes (omite documento/NIT ya existente). No actualiza registros previos.
 *
 * Uso:
 *   npx tsx scripts/import-ksc-customers.ts [--dry-run]
 *
 * Requiere DATABASE_URL (Prisma carga `.env`).
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { PrismaClient, type CustomerType, type EntityStatus, type Prisma } from '@prisma/client';

const BUSINESS_ID = 'c43f8aa0-8748-473c-a658-0aee949d4a35';
/** Usuario activo del negocio (auditoría createdBy/updatedBy). */
const ACTOR_USER_ID = '39438208-e798-4aa1-9d45-bb48c5508fe1';
/** NIT del propio taller: no se importa como cliente. */
const SELF_NIT = '902044787';

const DATA_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  'data',
  'ksc-terceros-2026-12-05.json',
);

interface SourceRow {
  name: string;
  idType: string;
  identification: string;
  verificationDigit: string;
  address: string;
  city: string;
  phone: string;
  contactName: string;
  status: string;
}

interface MappedCustomer {
  type: CustomerType;
  status: EntityStatus;
  documentType: string | null;
  documentNumber: string | null;
  firstName: string | null;
  lastName: string | null;
  nit: string | null;
  legalName: string | null;
  tradeName: string | null;
  contactName: string | null;
  phone: string | null;
  address: string | null;
  verificationDigit: string | null;
  municipality: string | null;
  sourceKey: string;
  sourceName: string;
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

function trimOrNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const t = value.trim();
  return t ? t : null;
}

/** Limpia teléfonos Siigo tipo `-3104831609-000` o `605-0000000-`. */
function cleanPhone(raw: string): string | null {
  if (!raw?.trim()) return null;
  const parts = raw
    .split(/[-/\s]+/)
    .map((p) => digitsOnly(p))
    .filter(Boolean);
  const candidates = parts.filter((p) => p.length >= 7 && !/^0+$/.test(p));
  if (candidates.length === 0) return null;
  const mobile = candidates.find((p) => /^3\d{9}$/.test(p));
  if (mobile) return mobile;
  const ten = candidates.find((p) => p.length === 10);
  if (ten) return ten;
  return [...candidates].sort((a, b) => b.length - a.length)[0] ?? null;
}

function cleanAddress(raw: string): string | null {
  const t = trimOrNull(raw);
  if (!t) return null;
  if (/^no aplica$/i.test(t)) return null;
  return t.slice(0, 240);
}

function splitPersonName(fullName: string): { firstName: string; lastName: string | null } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: fullName.trim(), lastName: null };
  if (parts.length === 1) return { firstName: parts[0], lastName: null };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function mapRow(row: SourceRow): MappedCustomer | { skip: string; sourceName: string } {
  const name = trimOrNull(row.name);
  const identification = digitsOnly(row.identification);
  if (!name || !identification) {
    return { skip: 'sin nombre o identificación', sourceName: row.name || '(vacío)' };
  }

  const idType = row.idType.trim().toLowerCase();
  const phone = cleanPhone(row.phone);
  const address = cleanAddress(row.address);
  const municipality = trimOrNull(row.city);
  const dv = trimOrNull(row.verificationDigit);
  const contactRaw = trimOrNull(row.contactName);
  const status: EntityStatus = /inactivo/i.test(row.status) ? 'INACTIVE' : 'ACTIVE';

  if (idType.includes('cédula') || idType.includes('cedula')) {
    const { firstName, lastName } = splitPersonName(name);
    return {
      type: 'PERSON',
      status,
      documentType: 'CC',
      documentNumber: identification.slice(0, 40),
      firstName: firstName.slice(0, 120),
      lastName: lastName ? lastName.slice(0, 120) : null,
      nit: null,
      legalName: null,
      tradeName: null,
      contactName: null,
      phone,
      address,
      verificationDigit: dv ? dv.slice(0, 2) : null,
      municipality: municipality ? municipality.slice(0, 120) : null,
      sourceKey: `PERSON:CC:${identification}`,
      sourceName: name,
    };
  }

  if (idType === 'nit' || idType.includes('nit')) {
    if (identification === SELF_NIT) {
      return { skip: 'negocio propio (no es cliente)', sourceName: name };
    }
    const contactName =
      contactRaw && contactRaw.toLowerCase() !== name.toLowerCase()
        ? contactRaw.slice(0, 180)
        : null;
    return {
      type: 'COMPANY',
      status,
      documentType: null,
      documentNumber: null,
      firstName: null,
      lastName: null,
      nit: identification.slice(0, 30),
      legalName: name.slice(0, 180),
      tradeName: null,
      contactName,
      phone,
      address,
      verificationDigit: dv ? dv.slice(0, 2) : null,
      municipality: municipality ? municipality.slice(0, 120) : null,
      sourceKey: `COMPANY:NIT:${identification}`,
      sourceName: name,
    };
  }

  return { skip: `tipo de identificación no soportado: ${row.idType}`, sourceName: name };
}

function isMapped(value: MappedCustomer | { skip: string; sourceName: string }): value is MappedCustomer {
  return !('skip' in value);
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = JSON.parse(readFileSync(DATA_FILE, 'utf8')) as SourceRow[];
  const prisma = new PrismaClient();

  try {
    const business = await prisma.business.findUnique({ where: { id: BUSINESS_ID } });
    if (!business) {
      throw new Error(`Negocio no encontrado: ${BUSINESS_ID}`);
    }
    console.log(`Negocio: ${business.name} (${business.id})`);
    console.log(`Fuente: ${DATA_FILE} (${raw.length} filas)`);
    console.log(dryRun ? 'Modo: DRY-RUN (no escribe)' : 'Modo: WRITE');

    const existing = await prisma.customer.findMany({
      where: { businessId: BUSINESS_ID },
      select: { type: true, documentType: true, documentNumber: true, nit: true },
    });
    const existingKeys = new Set<string>();
    for (const c of existing) {
      if (c.type === 'PERSON' && c.documentType && c.documentNumber) {
        existingKeys.add(`PERSON:${c.documentType}:${digitsOnly(c.documentNumber)}`);
      }
      if (c.type === 'COMPANY' && c.nit) {
        existingKeys.add(`COMPANY:NIT:${digitsOnly(c.nit)}`);
      }
    }
    console.log(`Clientes ya en BD: ${existing.length}`);

    const mapped: MappedCustomer[] = [];
    const skipped: { sourceName: string; reason: string }[] = [];
    const seenKeys = new Set<string>();

    for (const row of raw) {
      const result = mapRow(row);
      if (!isMapped(result)) {
        skipped.push({ sourceName: result.sourceName, reason: result.skip });
        continue;
      }
      if (seenKeys.has(result.sourceKey)) {
        skipped.push({ sourceName: result.sourceName, reason: 'duplicado en archivo' });
        continue;
      }
      seenKeys.add(result.sourceKey);
      if (existingKeys.has(result.sourceKey)) {
        skipped.push({ sourceName: result.sourceName, reason: 'ya existe en BD' });
        continue;
      }
      mapped.push(result);
    }

    const persons = mapped.filter((m) => m.type === 'PERSON').length;
    const companies = mapped.filter((m) => m.type === 'COMPANY').length;
    console.log(`A crear: ${mapped.length} (PERSON=${persons}, COMPANY=${companies})`);
    console.log(`Omitidos: ${skipped.length}`);
    const skipReasons = skipped.reduce<Record<string, number>>((acc, s) => {
      acc[s.reason] = (acc[s.reason] ?? 0) + 1;
      return acc;
    }, {});
    console.log('Motivos omitidos:', skipReasons);

    if (dryRun) {
      console.log('Muestra (5):', mapped.slice(0, 5).map((m) => ({
        type: m.type,
        name: m.sourceName,
        doc: m.documentNumber ?? m.nit,
        phone: m.phone,
        city: m.municipality,
      })));
      return;
    }

    const BATCH = 50;
    let created = 0;
    for (let i = 0; i < mapped.length; i += BATCH) {
      const chunk = mapped.slice(i, i + BATCH);
      const data: Prisma.CustomerCreateManyInput[] = chunk.map((m) => ({
        id: randomUUID(),
        businessId: BUSINESS_ID,
        type: m.type,
        status: m.status,
        documentType: m.documentType,
        documentNumber: m.documentNumber,
        firstName: m.firstName,
        lastName: m.lastName,
        nit: m.nit,
        legalName: m.legalName,
        tradeName: m.tradeName,
        contactName: m.contactName,
        phone: m.phone,
        address: m.address,
        verificationDigit: m.verificationDigit,
        municipality: m.municipality,
        createdBy: ACTOR_USER_ID,
        updatedBy: ACTOR_USER_ID,
      }));
      const result = await prisma.customer.createMany({ data, skipDuplicates: true });
      created += result.count;
      console.log(`Lote ${Math.floor(i / BATCH) + 1}: +${result.count} (acum ${created})`);
    }

    const total = await prisma.customer.count({ where: { businessId: BUSINESS_ID } });
    console.log(`Listo. Creados en esta corrida≈${created}. Total clientes del negocio: ${total}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
