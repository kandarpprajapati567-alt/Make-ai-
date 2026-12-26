import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DRIVE_CAPACITY_GB,
  TOTAL_FEDERATION_CAPACITY_GB,
  canMoveArtifact,
  chooseDriveForArtifact,
  computeStorageSummary,
  formatStorageGb,
  planRebalanceMoves,
} from './storageFederation';
import type { StorageArtifact } from '../types/foundry';

const sampleArtifacts: StorageArtifact[] = [
  {
    id: 'a1',
    name: 'ds-llm.jsonl',
    projectId: 'p1',
    kind: 'dataset',
    modality: 'llm',
    format: 'JSONL',
    sizeGb: 250,
    driveId: 'drive_a',
    path: '/DriveA/datasets/ds-llm.jsonl',
    createdAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'a2',
    name: 'ds-video.tar',
    projectId: 'p2',
    kind: 'dataset',
    modality: 'video',
    format: 'TAR',
    sizeGb: 100,
    driveId: 'drive_a',
    path: '/DriveA/datasets/ds-video.tar',
    createdAt: '2026-12-02T00:00:00Z',
  },
  {
    id: 'b1',
    name: 'model-ckpt.safetensors',
    projectId: 'p1',
    kind: 'checkpoint',
    modality: 'llm',
    format: 'Safetensors',
    sizeGb: 60,
    driveId: 'drive_b',
    path: '/DriveB/checkpoints/model-ckpt.safetensors',
    createdAt: '2026-12-03T00:00:00Z',
  },
];

test('computes dual 400GB (800GB total) storage summary accurately', () => {
  const s = computeStorageSummary(sampleArtifacts);
  assert.equal(DRIVE_CAPACITY_GB, 400);
  assert.equal(TOTAL_FEDERATION_CAPACITY_GB, 800);
  assert.equal(s.driveA.usedGb, 350);
  assert.equal(s.driveA.freeGb, 50);
  assert.equal(s.driveB.usedGb, 60);
  assert.equal(s.driveB.freeGb, 340);
  assert.equal(s.totalUsedGb, 410);
  assert.equal(s.totalFreeGb, 390);
  assert.equal(s.imbalanceGb, 290);
});

test('chooseDriveForArtifact applies balanced and split_by_type policies with failover', () => {
  const balanced = chooseDriveForArtifact(sampleArtifacts, 20, 'dataset', 'balanced');
  assert.equal(balanced.driveId, 'drive_b');
  assert.equal(balanced.fallbackUsed, false);
  assert.equal(balanced.fits, true);

  const splitFits = chooseDriveForArtifact(sampleArtifacts, 30, 'dataset', 'split_by_type');
  assert.equal(splitFits.driveId, 'drive_a');
  assert.equal(splitFits.fallbackUsed, false);

  const splitFailover = chooseDriveForArtifact(sampleArtifacts, 80, 'dataset', 'split_by_type');
  assert.equal(splitFailover.driveId, 'drive_b');
  assert.equal(splitFailover.fallbackUsed, true);
  assert.equal(splitFailover.fits, true);

  const tooLarge = chooseDriveForArtifact(sampleArtifacts, 500, 'checkpoint', 'balanced');
  assert.equal(tooLarge.fits, false);
});

test('canMoveArtifact guards free space and no-op moves', () => {
  assert.equal(canMoveArtifact(sampleArtifacts, 'a1', 'drive_a').ok, false);
  assert.equal(canMoveArtifact(sampleArtifacts, 'missing', 'drive_b').ok, false);
  assert.equal(canMoveArtifact(sampleArtifacts, 'a2', 'drive_b').ok, true);
  assert.equal(canMoveArtifact(sampleArtifacts, 'b1', 'drive_a').ok, false);
});

test('planRebalanceMoves balances uneven drives safely', () => {
  const moves = planRebalanceMoves(sampleArtifacts, 20);
  assert.ok(moves.length >= 1);
  assert.equal(moves[0].from, 'drive_a');
  assert.equal(moves[0].to, 'drive_b');
  assert.equal(moves[0].artifactId, 'a2');
});

test('formatStorageGb formats MB and GB cleanly', () => {
  assert.equal(formatStorageGb(0.5), '512 MB');
  assert.equal(formatStorageGb(142.36), '142.4 GB');
});
