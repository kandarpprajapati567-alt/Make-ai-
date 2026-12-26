import { ArrowRight, HardDrive, Layers, Plus, Sparkles } from 'lucide-react';
import { FOUNDRY_AGENTS } from '../lib/seedData';
import { computeStorageSummary, formatStorageGb } from '../lib/storageFederation';
import type { Modality, NavView, ProjectRecord, WorkspaceState } from '../types/foundry';

interface OverviewViewProps {
  workspace: WorkspaceState;
  onNavigate: (view: NavView) => void;
  onSelectProject: (projectId: string, destination?: NavView) => void;
  onOpenNewBuild: () => void;
  onOpenStudioModality: (modality: Modality) => void;
}

const HERO_IMG = '/src/assets/images/foundry_hero_banner_1798284417445.jpg';
const STORAGE_IMG = '/src/assets/images/storage_cluster_visual_1798284405632.jpg';

const MODALITY_VISUALS: Record<Modality, { img: string; label: string; desc: string }> = {
  llm: {
    img: HERO_IMG,
    label: 'Language Models',
    desc: 'Instruction tuning, reasoning, code & multilingual chat.',
  },
  image: {
    img: '/src/assets/images/modality_image_preview_1798284409806.jpg',
    label: 'Image Models',
    desc: 'Prompt specs, vector SVG generation & Diffusers LoRA.',
  },
  audio: {
    img: '/src/assets/images/modality_audio_preview_1798284407866.jpg',
    label: 'Audio & Voice Models',
    desc: 'Live 24kHz WAV TTS, dual-speaker podcasts & synth loops.',
  },
  video: {
    img: '/src/assets/images/modality_video_preview_1798284412036.jpg',
    label: 'Video Models',
    desc: 'Multi-scene storyboards, WebM rendering & CogVideoX.',
  },
};

export function OverviewView({
  workspace,
  onNavigate,
  onSelectProject,
  onOpenNewBuild,
  onOpenStudioModality,
}: OverviewViewProps) {
  const storage = computeStorageSummary(workspace.artifacts);
  const totalRows = workspace.datasets.reduce((sum, ds) => sum + ds.rows.length, 0);
  const availableFreeGpus = workspace.gpuNodes.filter(
    (g) => g.tier === 'Free' && g.availability === 'Available'
  ).length;

  return (
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-lg border border-[#1E2D4A] min-h-[240px] flex items-end">
        <img
          src={HERO_IMG}
          alt="ModelFoundry dark compute data center aisle"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#080D1A]/95 via-[#0B1120]/80 to-[#0B1120]/45"
          aria-hidden="true"
        />
        <div className="relative z-10 p-6 sm:p-8 w-full flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-sky-300 tracking-wide mb-2">
              Plan · Dataset · Build · Evaluate · Deploy
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              Autonomous AI Production Factory
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Nine specialized agents collaborate from your instructions to curate training datasets,
              balance two 400 GB cloud storage drives, and ship LLM, image, audio, and video models.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenNewBuild}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New AI Build
            </button>
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-100 bg-[#111A2E]/90 hover:bg-[#16223B] border border-[#2C4166] rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
              Open Studio
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Flat KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#1E2D4A] border border-[#1E2D4A] rounded-lg overflow-hidden">
        <div className="p-4 sm:p-5 bg-[#111A2E]">
          <p className="text-xs text-slate-400">Active AI Models</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-semibold text-white font-mono tabular-nums whitespace-nowrap">
            {workspace.projects.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">LLM · Image · Audio · Video</p>
        </div>
        <div className="p-4 sm:p-5 bg-[#111A2E]">
          <p className="text-xs text-slate-400">Federated Storage</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-semibold text-white font-mono tabular-nums whitespace-nowrap">
            {storage.totalUsedGb.toFixed(0)}/{storage.totalCapacityGb} GB
          </p>
          <p className="mt-1 text-xs text-slate-500">{formatStorageGb(storage.totalFreeGb)} free pool</p>
        </div>
        <div className="p-4 sm:p-5 bg-[#111A2E]">
          <p className="text-xs text-slate-400">Curated Dataset Rows</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-semibold text-white font-mono tabular-nums whitespace-nowrap">
            {totalRows}
          </p>
          <p className="mt-1 text-xs text-slate-500">{workspace.datasets.length} versioned corpora</p>
        </div>
        <div className="p-4 sm:p-5 bg-[#111A2E]">
          <p className="text-xs text-slate-400">Free GPU Nodes Ready</p>
          <p className="mt-1.5 text-xl sm:text-2xl font-semibold text-white font-mono tabular-nums whitespace-nowrap">
            {availableFreeGpus} / {workspace.gpuNodes.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">Colab T4 · Kaggle T4×2</p>
        </div>
      </section>

      {/* Main Split: Agent Workforce + Dual 400GB Storage */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-6 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Multi-Agent Workforce
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Coordinated by Chief Orchestrator across planning, datasets, training scripts, QA, and deployment.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0 mt-0.5"
            >
              Inspect Pipeline
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-x-6 gap-y-5">
            {FOUNDRY_AGENTS.map((agent, idx) => (
              <div
                key={agent.id}
                className={
                  idx < 3
                    ? 'pt-3 border-t border-[#1E2D4A]/80 sm:border-t-0 sm:pt-0 first:border-t-0 first:pt-0'
                    : 'pt-3 border-t border-[#1E2D4A]/80 sm:pt-4'
                }
              >
                <p className="text-sm font-medium text-slate-100">{agent.name}</p>
                <p className="text-xs text-sky-400 mt-0.5">{agent.role}</p>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{agent.specialty}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden flex flex-col">
          <div className="relative h-40 shrink-0 bg-[#0B1120]">
            <img
              src={STORAGE_IMG}
              alt="Dual 400GB federated cloud storage drives linked together"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111A2E] via-transparent to-transparent" />
          </div>
          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-white">
                  Storage Federation
                </h2>
                <HardDrive className="h-4 w-4 text-sky-400" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-400 mt-1">
                2 federated cloud accounts · 400 GB + 400 GB unified catalogue
              </p>

              <div className="mt-4 space-y-3.5">
                {[storage.driveA, storage.driveB].map((d) => (
                  <div key={d.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-200 font-medium">{d.label}</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {d.usedGb.toFixed(1)} / {d.capacityGb} GB
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0B1120] border border-[#1E2D4A] overflow-hidden">
                      <div
                        className={`h-full transition-all ${
                          d.utilizationPct > 85 ? 'bg-amber-500' : 'bg-sky-500'
                        }`}
                        style={{ width: `${d.utilizationPct}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                      {formatStorageGb(d.freeGb)} free · {d.artifactCount} artifacts
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('storage')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 bg-[#0B1120] hover:bg-[#16223B] border border-[#243656] rounded-md transition-colors"
            >
              Manage Dual Drives
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* Multimodal AI Capabilities */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-lg font-semibold text-white">
            Multimodal Production Studios
          </h2>
          <span className="text-xs text-slate-400">Live execution + exportable Colab packages</span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['llm', 'image', 'audio', 'video'] as Modality[]).map((mod) => {
            const info = MODALITY_VISUALS[mod];
            const count = workspace.projects.filter((p) => p.modality === mod).length;
            return (
              <button
                key={mod}
                type="button"
                onClick={() => onOpenStudioModality(mod)}
                className="group text-left rounded-lg overflow-hidden border border-[#1E2D4A] bg-[#111A2E] hover:border-sky-500/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 flex flex-col"
              >
                <div className="relative h-32 w-full bg-[#0B1120] overflow-hidden">
                  <img
                    src={info.img}
                    alt={`${info.label} studio preview`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111A2E] via-[#111A2E]/30 to-transparent" />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-100">{info.label}</p>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{info.desc}</p>
                  </div>
                  <p className="mt-3 text-xs font-mono tabular-nums text-sky-400">
                    {count} {count === 1 ? 'model' : 'models'} ready →
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Projects Table */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1E2D4A]">
          <div className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-white">
              Production Model Registry
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('universe')}
            className="text-xs font-medium text-sky-400 hover:text-sky-300"
          >
            View AI Universe
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#1E2D4A] text-xs font-medium text-slate-400 bg-[#0D1526]">
                <th className="py-3 px-6">Model Name</th>
                <th className="py-3 px-4">Modality</th>
                <th className="py-3 px-4">Architecture</th>
                <th className="py-3 px-4 text-right">Est. VRAM</th>
                <th className="py-3 px-4">Target Drive</th>
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-6 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D4A]">
              {workspace.projects.map((p: ProjectRecord) => (
                <tr key={p.id} className="hover:bg-[#16223B]/60 transition-colors">
                  <td className="py-3.5 px-6">
                    <p className="font-medium text-slate-100">{p.name}</p>
                    <p className="text-xs text-slate-500 truncate max-w-xs">{p.goal}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-300 capitalize">{p.modality}</td>
                  <td className="py-3.5 px-4 text-xs text-slate-400">
                    {p.architecture.parameterCountBillions}B · {p.architecture.precision} ·{' '}
                    {p.architecture.format}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-200 font-mono tabular-nums text-right">
                    {p.architecture.estimatedVramGb.toFixed(1)} GB
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-300">
                    {p.assignedDrive === 'drive_a' ? 'Drive A' : 'Drive B'}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-sky-400">
                    {p.currentVersion}
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <button
                      type="button"
                      onClick={() => onSelectProject(p.id, 'pipeline')}
                      className="text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap"
                    >
                      Open Build
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
