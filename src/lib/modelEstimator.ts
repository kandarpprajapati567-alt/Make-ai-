import type { GpuNode, Modality, Precision } from '../types/foundry';

export const PRECISION_BYTES: Record<Precision, number> = {
  fp32: 4,
  bf16: 2,
  fp16: 2,
  int8: 1,
  int4: 0.55,
};

export const DEFAULT_GPU_NODES: GpuNode[] = [
  {
    id: 'gpu-colab-t4',
    name: 'Google Colab T4',
    provider: 'Google Colab',
    vramGb: 16,
    ramGb: 12.7,
    tier: 'Free',
    availability: 'Available',
    hourlyRateLabel: 'Free tier',
  },
  {
    id: 'gpu-kaggle-2xt4',
    name: 'Kaggle T4 × 2',
    provider: 'Kaggle Compute',
    vramGb: 30,
    ramGb: 29,
    tier: 'Free',
    availability: 'Available',
    hourlyRateLabel: '30 hrs / week free',
  },
  {
    id: 'gpu-local-rtx',
    name: 'Local Workstation',
    provider: 'Local Worker',
    vramGb: 24,
    ramGb: 64,
    tier: 'Local',
    availability: 'Standby',
    hourlyRateLabel: 'On-premise',
  },
  {
    id: 'gpu-cloud-a100',
    name: 'Cloud A100 80GB',
    provider: 'Remote Cluster',
    vramGb: 80,
    ramGb: 160,
    tier: 'Cloud',
    availability: 'Available',
    hourlyRateLabel: 'Burst / Paid',
  },
];

export interface VramEstimateInput {
  parameterCountBillions: number;
  precision: Precision;
  trainingMethod: 'scratch' | 'lora' | 'qlora' | 'full_finetune';
  modality: Modality;
  batchSize: number;
}

export interface VramEstimateResult {
  weightsGb: number;
  optimizerAndGradsGb: number;
  activationsGb: number;
  totalVramGb: number;
  fitsSingleT4: boolean;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function estimateVramRequirements(
  input: VramEstimateInput
): VramEstimateResult {
  const paramsB = Math.max(0.05, input.parameterCountBillions);
  const bytesPerParam = PRECISION_BYTES[input.precision];
  const weightsGb = paramsB * bytesPerParam;

  let optimizerMultiplier = 0.25;
  if (input.trainingMethod === 'scratch' || input.trainingMethod === 'full_finetune') {
    optimizerMultiplier = input.precision === 'fp32' ? 3 : 4;
  } else if (input.trainingMethod === 'lora') {
    optimizerMultiplier = 0.35;
  } else if (input.trainingMethod === 'qlora') {
    optimizerMultiplier = 0.2;
  }

  const optimizerAndGradsGb = paramsB * optimizerMultiplier;

  const modalityFactor =
    input.modality === 'video'
      ? 2.8
      : input.modality === 'image'
        ? 1.7
        : input.modality === 'audio'
          ? 1.3
          : 1.0;

  const batchFactor = Math.max(1, Math.sqrt(Math.max(1, input.batchSize)));
  const activationsGb = 1.2 + paramsB * 0.35 * modalityFactor * (batchFactor / 2);

  const totalVramGb = round1(weightsGb + optimizerAndGradsGb + activationsGb);
  return {
    weightsGb: round1(weightsGb),
    optimizerAndGradsGb: round1(optimizerAndGradsGb),
    activationsGb: round1(activationsGb),
    totalVramGb,
    fitsSingleT4: totalVramGb <= 15.5,
  };
}

export function matchBestGpuNode(
  requiredVramGb: number,
  nodes: GpuNode[] = DEFAULT_GPU_NODES
): { node: GpuNode | null; shardingRequired: boolean; reason: string } {
  const available = nodes
    .filter((n) => n.availability !== 'Busy')
    .sort((a, b) => {
      if (a.tier === 'Free' && b.tier !== 'Free') return -1;
      if (b.tier === 'Free' && a.tier !== 'Free') return 1;
      return a.vramGb - b.vramGb;
    });

  const fitting = available.find((n) => n.vramGb >= requiredVramGb);
  if (fitting) {
    return {
      node: fitting,
      shardingRequired: false,
      reason: `Fits cleanly inside ${fitting.name} (${fitting.vramGb} GB VRAM).`,
    };
  }

  const largest = [...nodes].sort((a, b) => b.vramGb - a.vramGb)[0] ?? null;
  return {
    node: largest,
    shardingRequired: true,
    reason: largest
      ? `Needs ${requiredVramGb.toFixed(1)} GB VRAM — enable FSDP/DeepSpeed sharding across multiple ${largest.name} nodes or switch to QLoRA int4.`
      : 'No GPU node registered.',
  };
}

export function estimateDatasetSizeGb(modality: Modality, sampleCount: number): number {
  const count = Math.max(1, sampleCount);
  const mbPerSample =
    modality === 'video' ? 14 : modality === 'audio' ? 2.4 : modality === 'image' ? 1.8 : 0.08;
  return Math.max(0.05, Math.round(((count * mbPerSample) / 1024) * 100) / 100);
}

export function estimateTrainingMinutes(params: {
  parameterCountBillions: number;
  modality: Modality;
  sampleCount: number;
  epochs: number;
  gpuVramGb: number;
}): number {
  const baseSteps = Math.max(10, (params.sampleCount * params.epochs) / 8);
  const modalityCost =
    params.modality === 'video'
      ? 2.6
      : params.modality === 'image'
        ? 1.5
        : params.modality === 'audio'
          ? 1.15
          : 0.7;
  const speedFactor = Math.max(0.5, params.gpuVramGb / 16);
  const rawMinutes =
    ((baseSteps * params.parameterCountBillions * modalityCost) / (18 * speedFactor));
  return Math.max(4, Math.round(rawMinutes));
}
