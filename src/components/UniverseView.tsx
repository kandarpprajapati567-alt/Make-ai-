import { useState } from 'react';
import { Cpu } from 'lucide-react';
import {
  DEFAULT_GPU_NODES,
  estimateDatasetSizeGb,
  estimateTrainingMinutes,
  estimateVramRequirements,
  matchBestGpuNode,
} from '../lib/modelEstimator';
import { formatStorageGb } from '../lib/storageFederation';
import type { Modality, Precision, ProjectRecord } from '../types/foundry';

interface UniverseViewProps {
  projects: ProjectRecord[];
  onOpenProject: (id: string) => void;
}

export function UniverseView({ projects, onOpenProject }: UniverseViewProps) {
  const [paramsB, setParamsB] = useState(7);
  const [modality, setModality] = useState<Modality>('llm');
  const [precision, setPrecision] = useState<Precision>('int4');
  const [method, setMethod] = useState<'scratch' | 'lora' | 'qlora' | 'full_finetune'>('qlora');
  const [batchSize, setBatchSize] = useState(4);
  const [samples, setSamples] = useState(2000);
  const [epochs, setEpochs] = useState(3);

  const vram = estimateVramRequirements({
    parameterCountBillions: paramsB,
    precision,
    trainingMethod: method,
    modality,
    batchSize,
  });
  const gpuMatch = matchBestGpuNode(vram.totalVramGb, DEFAULT_GPU_NODES);
  const dsGb = estimateDatasetSizeGb(modality, samples);
  const minutes = estimateTrainingMinutes({
    parameterCountBillions: paramsB,
    modality,
    sampleCount: samples,
    epochs,
    gpuVramGb: gpuMatch.node?.vramGb ?? 16,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">
          AI Universe & GPU Federation
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Inspect model formats (GGUF, Safetensors, Diffusers) and size VRAM, training time, and 400 GB drive footprints.
        </p>
      </div>

      {/* Interactive VRAM & Compute Calculator */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-white">
            Compute & VRAM Estimator
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="est-params" className="block text-xs text-slate-400 mb-1">
              Parameters ({paramsB}B)
            </label>
            <input
              id="est-params"
              type="range"
              min={0.5}
              max={32}
              step={0.5}
              value={paramsB}
              onChange={(e) => setParamsB(Number(e.target.value))}
              className="w-full accent-sky-500"
            />
          </div>
          <div>
            <label htmlFor="est-modality" className="block text-xs text-slate-400 mb-1">
              Modality
            </label>
            <select
              id="est-modality"
              value={modality}
              onChange={(e) => setModality(e.target.value as Modality)}
              className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            >
              <option value="llm">LLM (Language)</option>
              <option value="image">Image Diffusion</option>
              <option value="audio">Audio / Voice</option>
              <option value="video">Video Generation</option>
            </select>
          </div>
          <div>
            <label htmlFor="est-precision" className="block text-xs text-slate-400 mb-1">
              Precision
            </label>
            <select
              id="est-precision"
              value={precision}
              onChange={(e) => setPrecision(e.target.value as Precision)}
              className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            >
              <option value="int4">int4 (GGUF / QLoRA)</option>
              <option value="int8">int8</option>
              <option value="fp16">fp16</option>
              <option value="bf16">bf16</option>
              <option value="fp32">fp32</option>
            </select>
          </div>
          <div>
            <label htmlFor="est-method" className="block text-xs text-slate-400 mb-1">
              Training Method
            </label>
            <select
              id="est-method"
              value={method}
              onChange={(e) =>
                setMethod(e.target.value as 'scratch' | 'lora' | 'qlora' | 'full_finetune')
              }
              className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            >
              <option value="qlora">QLoRA</option>
              <option value="lora">LoRA</option>
              <option value="full_finetune">Full Fine-Tune</option>
              <option value="scratch">From Scratch</option>
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="est-batch" className="block text-xs text-slate-400 mb-1">
              Batch Size
            </label>
            <input
              id="est-batch"
              type="number"
              min={1}
              max={64}
              value={batchSize}
              onChange={(e) => setBatchSize(Math.max(1, Number(e.target.value)))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="est-samples" className="block text-xs text-slate-400 mb-1">
              Dataset Samples
            </label>
            <input
              id="est-samples"
              type="number"
              min={100}
              step={100}
              value={samples}
              onChange={(e) => setSamples(Math.max(100, Number(e.target.value)))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="est-epochs" className="block text-xs text-slate-400 mb-1">
              Epochs
            </label>
            <input
              id="est-epochs"
              type="number"
              min={1}
              max={20}
              value={epochs}
              onChange={(e) => setEpochs(Math.max(1, Number(e.target.value)))}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border border-[#1E2D4A] rounded-md bg-[#0B1120] divide-y lg:divide-y-0 lg:divide-x divide-[#1E2D4A]">
          <div className="p-4">
            <p className="text-xs text-slate-400">Required VRAM</p>
            <p className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
              {vram.totalVramGb.toFixed(1)} GB
            </p>
            <p className="text-[11px] text-slate-500 font-mono">
              W {vram.weightsGb} · O {vram.optimizerAndGradsGb} · A {vram.activationsGb}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-400">Recommended GPU</p>
            <p className="text-sm font-semibold text-sky-300 mt-1">
              {gpuMatch.node?.name ?? 'N/A'}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">{gpuMatch.shardingRequired ? 'Sharding needed' : 'Single node fit'}</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-400">Est. Drive Dataset</p>
            <p className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
              {formatStorageGb(dsGb)}
            </p>
            <p className="text-[11px] text-slate-500">Out of 800 GB pool</p>
          </div>
          <div className="p-4">
            <p className="text-xs text-slate-400">Est. Training Time</p>
            <p className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
              ~{minutes} min
            </p>
            <p className="text-[11px] text-slate-500">{epochs} epoch(s) on node</p>
          </div>
        </div>
        <p className="text-xs text-slate-400">{gpuMatch.reason}</p>
      </section>

      {/* GPU Federation Nodes */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2D4A]">
          <h2 className="font-display text-base font-semibold text-white">
            Federated GPU Compute Pool
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#1E2D4A]">
          {DEFAULT_GPU_NODES.map((node) => (
            <div key={node.id} className="p-5">
              <p className="text-xs text-sky-400">{node.tier}</p>
              <p className="text-sm font-semibold text-white mt-1">{node.name}</p>
              <p className="text-xs text-slate-400 font-mono tabular-nums mt-1.5">
                {node.vramGb} GB VRAM · {node.ramGb} GB RAM
              </p>
              <p className="text-xs text-slate-500 mt-1">{node.hourlyRateLabel} · {node.availability}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Model Catalogue */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2D4A]">
          <h2 className="font-display text-base font-semibold text-white">Model Catalogue</h2>
        </div>
        <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-[#1E2D4A]">
          {projects.map((p) => (
            <div key={p.id} className="bg-[#111A2E] p-5 flex flex-col justify-between gap-3">
              <div>
                <p className="text-xs text-sky-400 capitalize">
                  {p.modality} · {p.architecture.format} · {p.currentVersion}
                </p>
                <h3 className="font-display text-base font-semibold text-white mt-1">{p.name}</h3>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">{p.goal}</p>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-2">
                  {p.architecture.layers} layers · hidden {p.architecture.hiddenSize} ·{' '}
                  {p.architecture.contextOrResolution}
                </p>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onOpenProject(p.id)}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  Open Pipeline & Scripts →
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
