import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateDatasetSizeGb,
  estimateTrainingMinutes,
  estimateVramRequirements,
  matchBestGpuNode,
} from './modelEstimator';

test('QLoRA int4 fits 7B LLM inside a single 16GB T4 GPU', () => {
  const est = estimateVramRequirements({
    parameterCountBillions: 7,
    precision: 'int4',
    trainingMethod: 'qlora',
    modality: 'llm',
    batchSize: 4,
  });
  assert.ok(est.totalVramGb < 16, `Expected < 16GB, got ${est.totalVramGb}`);
  assert.equal(est.fitsSingleT4, true);

  const gpu = matchBestGpuNode(est.totalVramGb);
  assert.equal(gpu.node?.id, 'gpu-colab-t4');
  assert.equal(gpu.shardingRequired, false);
});

test('Full fine-tune 7B bf16 requires sharding or cloud A100', () => {
  const est = estimateVramRequirements({
    parameterCountBillions: 7,
    precision: 'bf16',
    trainingMethod: 'full_finetune',
    modality: 'video',
    batchSize: 4,
  });
  assert.equal(est.fitsSingleT4, false);
  const gpu = matchBestGpuNode(est.totalVramGb);
  assert.ok(gpu.node !== null);
  assert.equal(gpu.node.tier, 'Cloud');
});

test('dataset size and training duration scale with modality', () => {
  const llmGb = estimateDatasetSizeGb('llm', 1000);
  const videoGb = estimateDatasetSizeGb('video', 1000);
  assert.ok(videoGb > llmGb);

  const tLlm = estimateTrainingMinutes({
    parameterCountBillions: 3,
    modality: 'llm',
    sampleCount: 500,
    epochs: 2,
    gpuVramGb: 16,
  });
  const tVideo = estimateTrainingMinutes({
    parameterCountBillions: 3,
    modality: 'video',
    sampleCount: 500,
    epochs: 2,
    gpuVramGb: 16,
  });
  assert.ok(tVideo > tLlm);
});
