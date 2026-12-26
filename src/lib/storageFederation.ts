import type {
  ArtifactKind,
  StorageArtifact,
  StorageDriveId,
  StoragePolicy,
} from '../types/foundry';

export const DRIVE_CAPACITY_GB = 400;
export const TOTAL_FEDERATION_CAPACITY_GB = DRIVE_CAPACITY_GB * 2;

export interface DriveSpec {
  id: StorageDriveId;
  label: string;
  accountHint: string;
  capacityGb: number;
  primaryRole: string;
}

export const DRIVE_SPECS: Record<StorageDriveId, DriveSpec> = {
  drive_a: {
    id: 'drive_a',
    label: 'Cloud Drive A',
    accountHint: 'account-1@drive-federation',
    capacityGb: DRIVE_CAPACITY_GB,
    primaryRole: 'Datasets, configs & code packages',
  },
  drive_b: {
    id: 'drive_b',
    label: 'Cloud Drive B',
    accountHint: 'account-2@drive-federation',
    capacityGb: DRIVE_CAPACITY_GB,
    primaryRole: 'Checkpoints, GGUF weights & media assets',
  },
};

export interface DriveSummary {
  id: StorageDriveId;
  label: string;
  capacityGb: number;
  usedGb: number;
  freeGb: number;
  utilizationPct: number;
  artifactCount: number;
  byKind: Record<ArtifactKind, number>;
}

export interface StorageFederationSummary {
  driveA: DriveSummary;
  driveB: DriveSummary;
  totalCapacityGb: number;
  totalUsedGb: number;
  totalFreeGb: number;
  totalUtilizationPct: number;
  totalArtifacts: number;
  imbalanceGb: number;
}

function emptyKindTotals(): Record<ArtifactKind, number> {
  return { dataset: 0, checkpoint: 0, media: 0, code: 0, logs: 0 };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildDriveSummary(
  id: StorageDriveId,
  artifacts: StorageArtifact[]
): DriveSummary {
  const driveItems = artifacts.filter((a) => a.driveId === id);
  const byKind = emptyKindTotals();
  let usedGb = 0;
  for (const item of driveItems) {
    const safeSize = Math.max(0, Number.isFinite(item.sizeGb) ? item.sizeGb : 0);
    usedGb += safeSize;
    byKind[item.kind] = round2(byKind[item.kind] + safeSize);
  }
  usedGb = round2(usedGb);
  const freeGb = round2(Math.max(0, DRIVE_CAPACITY_GB - usedGb));
  const utilizationPct = round2(Math.min(100, (usedGb / DRIVE_CAPACITY_GB) * 100));
  return {
    id,
    label: DRIVE_SPECS[id].label,
    capacityGb: DRIVE_CAPACITY_GB,
    usedGb,
    freeGb,
    utilizationPct,
    artifactCount: driveItems.length,
    byKind,
  };
}

export function computeStorageSummary(
  artifacts: StorageArtifact[]
): StorageFederationSummary {
  const driveA = buildDriveSummary('drive_a', artifacts);
  const driveB = buildDriveSummary('drive_b', artifacts);
  const totalUsedGb = round2(driveA.usedGb + driveB.usedGb);
  const totalFreeGb = round2(Math.max(0, TOTAL_FEDERATION_CAPACITY_GB - totalUsedGb));
  const totalUtilizationPct = round2(
    Math.min(100, (totalUsedGb / TOTAL_FEDERATION_CAPACITY_GB) * 100)
  );
  return {
    driveA,
    driveB,
    totalCapacityGb: TOTAL_FEDERATION_CAPACITY_GB,
    totalUsedGb,
    totalFreeGb,
    totalUtilizationPct,
    totalArtifacts: artifacts.length,
    imbalanceGb: round2(Math.abs(driveA.usedGb - driveB.usedGb)),
  };
}

export function chooseDriveForArtifact(
  artifacts: StorageArtifact[],
  sizeGb: number,
  kind: ArtifactKind,
  policy: StoragePolicy
): { driveId: StorageDriveId; fallbackUsed: boolean; fits: boolean } {
  const summary = computeStorageSummary(artifacts);
  const safeSize = Math.max(0, sizeGb);
  const fitsA = summary.driveA.freeGb >= safeSize;
  const fitsB = summary.driveB.freeGb >= safeSize;

  let preferred: StorageDriveId;
  if (policy === 'prefer_a') {
    preferred = 'drive_a';
  } else if (policy === 'prefer_b') {
    preferred = 'drive_b';
  } else if (policy === 'split_by_type') {
    preferred = kind === 'dataset' || kind === 'code' || kind === 'logs' ? 'drive_a' : 'drive_b';
  } else {
    preferred = summary.driveA.freeGb >= summary.driveB.freeGb ? 'drive_a' : 'drive_b';
  }

  const alternate: StorageDriveId = preferred === 'drive_a' ? 'drive_b' : 'drive_a';
  const preferredFits = preferred === 'drive_a' ? fitsA : fitsB;
  const alternateFits = alternate === 'drive_a' ? fitsA : fitsB;

  if (preferredFits) {
    return { driveId: preferred, fallbackUsed: false, fits: true };
  }
  if (alternateFits) {
    return { driveId: alternate, fallbackUsed: true, fits: true };
  }
  return { driveId: preferred, fallbackUsed: false, fits: false };
}

export function canMoveArtifact(
  artifacts: StorageArtifact[],
  artifactId: string,
  targetDrive: StorageDriveId
): { ok: boolean; reason?: string } {
  const artifact = artifacts.find((a) => a.id === artifactId);
  if (!artifact) {
    return { ok: false, reason: 'Artifact not found.' };
  }
  if (artifact.driveId === targetDrive) {
    return { ok: false, reason: `Already stored on ${DRIVE_SPECS[targetDrive].label}.` };
  }
  const summary = computeStorageSummary(artifacts);
  const target = targetDrive === 'drive_a' ? summary.driveA : summary.driveB;
  if (target.freeGb < artifact.sizeGb) {
    return {
      ok: false,
      reason: `${DRIVE_SPECS[targetDrive].label} has only ${formatStorageGb(target.freeGb)} free (needs ${formatStorageGb(artifact.sizeGb)}).`,
    };
  }
  return { ok: true };
}

export interface RebalanceMove {
  artifactId: string;
  artifactName: string;
  from: StorageDriveId;
  to: StorageDriveId;
  sizeGb: number;
}

export function planRebalanceMoves(
  artifacts: StorageArtifact[],
  toleranceGb = 10
): RebalanceMove[] {
  const summary = computeStorageSummary(artifacts);
  if (summary.imbalanceGb <= toleranceGb) return [];

  const source: StorageDriveId =
    summary.driveA.usedGb > summary.driveB.usedGb ? 'drive_a' : 'drive_b';
  const target: StorageDriveId = source === 'drive_a' ? 'drive_b' : 'drive_a';

  let remainingShift = round2(summary.imbalanceGb / 2);
  let targetFree = target === 'drive_a' ? summary.driveA.freeGb : summary.driveB.freeGb;

  const candidates = artifacts
    .filter((a) => a.driveId === source && !a.pinned)
    .sort((a, b) => b.sizeGb - a.sizeGb);

  const moves: RebalanceMove[] = [];
  for (const item of candidates) {
    if (remainingShift <= toleranceGb / 2) break;
    if (item.sizeGb <= targetFree && item.sizeGb <= remainingShift + toleranceGb / 2) {
      moves.push({
        artifactId: item.id,
        artifactName: item.name,
        from: source,
        to: target,
        sizeGb: item.sizeGb,
      });
      remainingShift = round2(remainingShift - item.sizeGb);
      targetFree = round2(targetFree - item.sizeGb);
    }
  }
  return moves;
}

export function formatStorageGb(gb: number): string {
  const safe = Math.max(0, Number.isFinite(gb) ? gb : 0);
  if (safe < 1) {
    return `${Math.round(safe * 1024)} MB`;
  }
  return `${safe.toFixed(1)} GB`;
}
