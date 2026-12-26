import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDatasetQuality,
  deduplicateRows,
  generateProjectCodePackage,
  serializeToCsv,
  serializeToJsonl,
  splitDataset,
} from './datasetUtils';
import type { DatasetRow } from '../types/foundry';

const rawRows: DatasetRow[] = [
  { id: '1', instruction: 'Hello AI', input: '', output: 'Hi there!', modalityTag: 'llm' },
  { id: '2', instruction: 'hello ai ', input: '', output: 'Duplicate', modalityTag: 'llm' },
  { id: '3', instruction: '', input: '', output: 'Empty instruction', modalityTag: 'llm' },
  { id: '4', instruction: 'Quote "test", line', input: 'ctx', output: 'Safe\nrow', modalityTag: 'llm' },
  { id: '5', instruction: 'Explain LoRA', input: '', output: 'Low-rank adaptation.', modalityTag: 'llm' },
];

test('deduplicateRows removes empty and case-insensitive duplicates', () => {
  const { cleaned, removedCount } = deduplicateRows(rawRows);
  assert.equal(cleaned.length, 3);
  assert.equal(removedCount, 2);
});

test('splitDataset partitions deterministically', () => {
  const ten: DatasetRow[] = Array.from({ length: 10 }, (_, i) => ({
    id: `r${i}`,
    instruction: `Q${i}`,
    output: `A${i}`,
    modalityTag: 'llm',
  }));
  const parts = splitDataset(ten, 0.8, 0.1);
  assert.equal(parts.train.length, 8);
  assert.equal(parts.val.length, 1);
  assert.equal(parts.test.length, 1);
});

test('quality metrics detect duplicates and serialize JSONL/CSV properly', () => {
  const report = calculateDatasetQuality(rawRows);
  assert.equal(report.totalRows, 5);
  assert.ok(report.duplicateCount >= 1);

  const { cleaned } = deduplicateRows(rawRows);
  const jsonlLines = serializeToJsonl(cleaned).split('\n');
  assert.equal(jsonlLines.length, 3);
  assert.equal(JSON.parse(jsonlLines[0]).instruction, 'Hello AI');

  const csv = serializeToCsv(cleaned);
  assert.ok(csv.includes('"Quote ""test"", line"'));
});

test('generateProjectCodePackage builds valid notebook JSON and training script', () => {
  const pkg = generateProjectCodePackage({
    name: 'TestVideoNet',
    modality: 'video',
    datasetName: 'Video Corpus',
    driveMountPath: '/content/drive/MyDrive/ModelFoundry',
    architecture: {
      backbone: 'CogVideoX',
      parameterCountBillions: 5,
      contextOrResolution: '720p',
      precision: 'bf16',
      format: 'webm-pack',
      trainingMethod: 'lora',
      layers: 24,
      hiddenSize: 2048,
      estimatedVramGb: 18,
      recommendedGpu: 'Kaggle T4 × 2',
      systemInstruction: 'Director agent',
      hyperparameters: {
        learningRate: '1e-4',
        batchSize: 1,
        epochs: 3,
        optimizer: 'adamw_8bit',
        scheduler: 'cosine',
      },
    },
  });
  assert.ok(pkg.trainPy.includes('CogVideoXPipeline'));
  assert.ok(pkg.dockerfile.includes('diffusers'));
  const nb = JSON.parse(pkg.notebookJson);
  assert.equal(nb.nbformat, 4);
  assert.equal(nb.cells.length, 3);
});
