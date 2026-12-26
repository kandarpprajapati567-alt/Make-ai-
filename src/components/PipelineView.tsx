import { useState } from 'react';
import { Check, Copy, Download, Play } from 'lucide-react';
import { downloadTextFile } from '../utils/browserUtils';
import type { ProjectRecord } from '../types/foundry';

interface PipelineViewProps {
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  onSelectProject: (id: string) => void;
  onOpenNewBuild: () => void;
  onOpenStudio: () => void;
}

type CodeTab = 'trainPy' | 'inferPy' | 'configJson' | 'dockerfile' | 'notebookJson';

const FILE_META: Record<CodeTab, { label: string; filename: string; mime: string }> = {
  trainPy: { label: 'train.py', filename: 'train.py', mime: 'text/x-python' },
  inferPy: { label: 'infer.py', filename: 'infer.py', mime: 'text/x-python' },
  configJson: { label: 'config.json', filename: 'config.json', mime: 'application/json' },
  dockerfile: { label: 'Dockerfile', filename: 'Dockerfile', mime: 'text/plain' },
  notebookJson: {
    label: 'model_foundry.ipynb',
    filename: 'model_foundry.ipynb',
    mime: 'application/x-ipynb+json',
  },
};

export function PipelineView({
  projects,
  activeProject,
  onSelectProject,
  onOpenNewBuild,
  onOpenStudio,
}: PipelineViewProps) {
  const [activeTab, setActiveTab] = useState<CodeTab>('trainPy');
  const [copied, setCopied] = useState(false);

  const fileContent = activeProject.files[activeTab];
  const fileInfo = FILE_META[activeTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fileContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Agent Pipeline & Code Package
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Review multi-agent execution logs and download runnable PyTorch, Diffusers, or Colab notebooks.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label htmlFor="pipeline-project" className="sr-only">
            Select AI Project
          </label>
          <select
            id="pipeline-project"
            value={activeProject.id}
            onChange={(e) => onSelectProject(e.target.value)}
            className="px-3 py-2 text-sm rounded-md bg-[#111A2E] border border-[#243656] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.modality.toUpperCase()})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onOpenStudio}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Test in Studio
          </button>
        </div>
      </div>

      {/* Model Blueprint Summary */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-5 border-b border-[#1E2D4A]">
          <div className="max-w-2xl">
            <p className="text-xs text-sky-400 capitalize">
              {activeProject.modality} model · {activeProject.currentVersion} ·{' '}
              {activeProject.assignedDrive === 'drive_a' ? 'Cloud Drive A' : 'Cloud Drive B'}
            </p>
            <h2 className="font-display text-xl font-semibold text-white mt-1">
              {activeProject.name}
            </h2>
            <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{activeProject.goal}</p>
          </div>
          <button
            type="button"
            onClick={onOpenNewBuild}
            className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0B1120] hover:bg-[#16223B] border border-[#243656] rounded-md whitespace-nowrap shrink-0"
          >
            Launch Another Build
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 text-sm">
          <div>
            <p className="text-xs text-slate-400">Backbone</p>
            <p className="text-slate-100 font-medium mt-0.5">{activeProject.architecture.backbone}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Scale & Precision</p>
            <p className="text-slate-100 font-mono tabular-nums mt-0.5">
              {activeProject.architecture.parameterCountBillions}B · {activeProject.architecture.precision} ·{' '}
              {activeProject.architecture.trainingMethod}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Recommended Compute</p>
            <p className="text-slate-100 font-medium mt-0.5">
              {activeProject.architecture.recommendedGpu}
            </p>
            <p className="text-xs text-slate-500 font-mono tabular-nums">
              {activeProject.architecture.estimatedVramGb.toFixed(1)} GB VRAM
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Hyperparameters</p>
            <p className="text-slate-100 font-mono tabular-nums mt-0.5">
              lr {activeProject.architecture.hyperparameters.learningRate} · bs{' '}
              {activeProject.architecture.hyperparameters.batchSize} ·{' '}
              {activeProject.architecture.hyperparameters.epochs} ep
            </p>
          </div>
        </div>
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Agent Execution Log */}
        <section className="lg:col-span-5 rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1E2D4A]">
            <h3 className="font-display text-base font-semibold text-white">
              Agent Execution Trace
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {activeProject.agentLogs.length} recorded handoffs from planning to release.
            </p>
          </div>
          <ol className="divide-y divide-[#1E2D4A]">
            {activeProject.agentLogs.map((step, i) => (
              <li key={step.id} className="px-5 py-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">
                    {String(i + 1).padStart(2, '0')}. {step.agentName}
                  </span>
                  <span className="text-sky-400 capitalize">{step.stage}</span>
                </div>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{step.summary}</p>
                <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-1.5">
                  Status: {step.status}
                  {step.durationMs ? ` · ${step.durationMs} ms` : ''}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Exportable Code & Colab Package */}
        <section className="lg:col-span-7 rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#1E2D4A] bg-[#0D1526]">
            <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Generated code files">
              {(Object.keys(FILE_META) as CodeTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === tab
                      ? 'bg-[#1A2A48] text-sky-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {FILE_META[tab].label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#111A2E] border border-[#243656] rounded-md"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(fileInfo.filename, fileContent, fileInfo.mime)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          </div>

          <pre className="p-5 text-xs font-mono text-slate-200 bg-[#080D1A] overflow-x-auto max-h-[520px] leading-relaxed">
            <code>{fileContent}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
