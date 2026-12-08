import { hasExactDataKeys } from './exact-data-shape.js';
import { isPlainJsonTree } from './plain-json-tree.js';
import { importSyntheticCatalog } from './import.js';
import { isStableId } from './identifiers.js';
import type { Catalog } from './model.js';
import { readManagerProfile, type ManagerProfile } from './manager-profile.js';
import { RNG_VERSION, SeededRng } from './rng.js';

/** Immutable career snapshot. Match and season state live in separate journals. */
interface InitialCareerBase {
  readonly careerId: string;
  readonly revision: 0;
  readonly engineVersion: '0';
  readonly rngAlgorithmVersion: typeof RNG_VERSION;
  readonly rngState: number;
  readonly basePackId: string;
  readonly basePackVersion: string;
  readonly selectedClubId: string;
  readonly catalog: Catalog;
}
export type InitialCareerSave = InitialCareerBase & (
  | { readonly saveSchemaVersion: 1; readonly managerProfile?: never }
  | { readonly saveSchemaVersion: 2; readonly managerProfile: ManagerProfile }
);

export type InitialCareerImportResult =
  | { readonly ok: true; readonly value: InitialCareerSave }
  | { readonly ok: false; readonly error:
    'TOO_LARGE' | 'INVALID_JSON' | 'INVALID_FORMAT' | 'INVALID_DATA' |
    'UNSUPPORTED_VERSION' | 'INTEGRITY_ERROR' | 'CRYPTO_UNAVAILABLE' };

const FORMAT = 'footclubsim-initial-career';
const MAX_EXPORT_LENGTH = 5_000_000;
const MAX_PAYLOAD_LENGTH = 4_500_000;
const HEX_SHA256 = /^[a-f0-9]{64}$/;
const INITIAL_KEYS = [
  'saveSchemaVersion', 'careerId', 'revision', 'engineVersion', 'rngAlgorithmVersion',
  'rngState', 'basePackId', 'basePackVersion', 'selectedClubId', 'catalog',
] as const;
const PROFILE_KEYS = [...INITIAL_KEYS, 'managerProfile'] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}


/** Validate and copy a potential snapshot without trusting its static TypeScript type. */
export function readInitialCareer(value: unknown): InitialCareerSave | null {
  if (!isRecord(value)) return null;
  const version: unknown = Object.getOwnPropertyDescriptor(value, 'saveSchemaVersion')?.value;
  if ((version !== 1 && version !== 2) ||
      !hasExactDataKeys(value, version === 1 ? INITIAL_KEYS : PROFILE_KEYS) ||
      value.revision !== 0 ||
      value.engineVersion !== '0' || value.rngAlgorithmVersion !== RNG_VERSION ||
      !isStableId(value.careerId) || !isStableId(value.basePackId) ||
      !isStableId(value.basePackVersion) || !isStableId(value.selectedClubId) ||
      !Number.isInteger(value.rngState) || (value.rngState as number) < 1 ||
      (value.rngState as number) > 0xffffffff) return null;

  const profile = value.saveSchemaVersion === 2 ? readManagerProfile(value.managerProfile) : null;
  if (value.saveSchemaVersion === 2 && !profile) return null;

  if (!isPlainJsonTree(value.catalog)) return null;
  let encodedCatalog: string;
  try { encodedCatalog = JSON.stringify(value.catalog); }
  catch { return null; }
  const imported = importSyntheticCatalog(encodedCatalog);
  if (!imported.ok || imported.value.packId !== value.basePackId ||
      imported.value.packVersion !== value.basePackVersion ||
      !imported.value.clubs.some(club => club.id === value.selectedClubId)) return null;

  const base: InitialCareerBase = {
    careerId: value.careerId, revision: 0, engineVersion: '0',
    rngAlgorithmVersion: RNG_VERSION, rngState: value.rngState as number,
    basePackId: value.basePackId, basePackVersion: value.basePackVersion,
    selectedClubId: value.selectedClubId, catalog: imported.value,
  };
  return profile ?
    { saveSchemaVersion: 2, ...base, managerProfile: profile } :
    { saveSchemaVersion: 1, ...base };
}

/** No browser storage or game-world mutation occurs during snapshot creation. */
export function createInitialCareer(
  catalog: Catalog, selectedClubId: string, seed: number, careerId: string,
  managerProfile?: ManagerProfile,
): InitialCareerSave {
  const snapshot = readInitialCareer({
    ...(managerProfile === undefined ?
      { saveSchemaVersion: 1 } : { saveSchemaVersion: 2, managerProfile }),
    careerId, revision: 0, engineVersion: '0',
    rngAlgorithmVersion: RNG_VERSION, rngState: new SeededRng(seed).snapshot(),
    basePackId: catalog.packId, basePackVersion: catalog.packVersion,
    selectedClubId, catalog,
  });
  if (!snapshot) throw new RangeError('Invalid initial career');
  return snapshot;
}

async function sha256(value: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const bytes = new TextEncoder().encode(value);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * SHA-256 detects accidental corruption only; it is not authentication.
 * The payload stays as a JSON string so that the exact validated bytes are hashed.
 */
export async function exportInitialCareer(snapshot: InitialCareerSave): Promise<string> {
  const validated = readInitialCareer(snapshot);
  if (!validated) throw new RangeError('Invalid initial career');
  const payload = JSON.stringify(validated);
  if (payload.length > MAX_PAYLOAD_LENGTH) throw new RangeError('Initial career too large');
  const checksum = await sha256(payload);
  if (checksum === null) throw new Error('Secure-context Web Crypto required for save export');
  const encoded = JSON.stringify({ format: FORMAT, checksumAlgorithm: 'sha256', checksum, payload });
  if (encoded.length > MAX_EXPORT_LENGTH) throw new RangeError('Initial career too large');
  return encoded;
}

/** Parse and verify in isolation. Callers must commit storage updates separately and atomically. */
export async function importInitialCareer(json: string): Promise<InitialCareerImportResult> {
  if (typeof json !== 'string' || json.length > MAX_EXPORT_LENGTH) {
    return { ok: false, error: 'TOO_LARGE' };
  }
  let envelope: unknown;
  try { envelope = JSON.parse(json) as unknown; }
  catch { return { ok: false, error: 'INVALID_JSON' }; }

  if (!isRecord(envelope) || envelope.format !== FORMAT ||
      envelope.checksumAlgorithm !== 'sha256' || Object.keys(envelope).length !== 4 ||
      typeof envelope.payload !== 'string' || typeof envelope.checksum !== 'string' ||
      !HEX_SHA256.test(envelope.checksum)) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }
  if (envelope.payload.length > MAX_PAYLOAD_LENGTH) return { ok: false, error: 'TOO_LARGE' };
  let digest: string | null;
  try { digest = await sha256(envelope.payload); }
  catch { return { ok: false, error: 'CRYPTO_UNAVAILABLE' }; }
  if (digest === null) return { ok: false, error: 'CRYPTO_UNAVAILABLE' };
  if (digest !== envelope.checksum) return { ok: false, error: 'INTEGRITY_ERROR' };

  let snapshot: unknown;
  try { snapshot = JSON.parse(envelope.payload) as unknown; }
  catch { return { ok: false, error: 'INVALID_JSON' }; }
  if (isRecord(snapshot) && snapshot.saveSchemaVersion !== 1 && snapshot.saveSchemaVersion !== 2) {
    return { ok: false, error: 'UNSUPPORTED_VERSION' };
  }
  const validated = readInitialCareer(snapshot);
  return validated ? { ok: true, value: validated } : { ok: false, error: 'INVALID_DATA' };
}
