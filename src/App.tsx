import { useEffect, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { NewBuildModal } from './components/NewBuildModal';
import { OverviewView } from './components/OverviewView';
import { PipelineView } from './components/PipelineView';
import { DatasetsView } from './components/DatasetsView';
import { StorageView } from './components/StorageView';
import { StudioView } from './components/StudioView';
import { UniverseView } from './components/UniverseView';
import { EvolutionView } from './components/EvolutionView';
import { createInitialWorkspaceState } from './lib/seedData';
import { generateProjectCodePackage } from './lib/datasetUtils';
import { estimateDatasetSizeGb, estimateVramRequirements, matchBestGpuNode } from './lib/modelEstimator';
import {
  chooseDriveForArtifact,
  computeStorageSummary,
  DRIVE_SPECS,
} from './lib/storageFederation';
import type {
  AgentId,
  DatasetRecord,
  DatasetRow,
  EvalReport,
  Modality,
  ModelArchitecture,
  ModelFormat,
  ModelVersion,
  NavView,
  Precision,
  ProjectRecord,
  StorageArtifact,
  StorageDriveId,
  StoragePolicy,
  WorkspaceState,
} from './types/foundry';

const STORAGE_KEY = 'modelfoundry_workspace_v1';

const VIEW_LABELS: Record<NavView, string> = {
  overview: 'Command Center',
  pipeline: 'Agent Pipeline',
  datasets: 'Datasets',
  storage: 'Storage Federation',
  studio: 'Multimodal Studio',
  universe: 'AI Universe & GPU',
  evolution: 'Evolution Engine',
};

function loadWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialWorkspaceState();
    const parsed = JSON.parse(raw) as WorkspaceState;
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
      return createInitialWorkspaceState();
    }
    return parsed;
  } catch {
    return createInitialWorkspaceState();
  }
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(loadWorkspace);
  const [activeView, setActiveView] = useState<NavView>('overview');
  const [studioModality, setStudioModality] = useState<Modality>('llm');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [newBuildOpen, setNewBuildOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Ignore quota errors in restricted environments
    }
  }, [workspace]);

  const storageSummary = computeStorageSummary(workspace.artifacts);
  const activeProject =
    workspace.projects.find((p) => p.id === workspace.activeProjectId) ??
    workspace.projects[0];

  const handleSelectProject = (projectId: string, destination?: NavView) => {
    setWorkspace((prev) => ({ ...prev, activeProjectId: projectId }));
    if (destination) setActiveView(destination);
  };

  const handleOpenStudioModality = (modality: Modality) => {
    setStudioModality(modality);
    const matching = workspace.projects.find((p) => p.modality === modality);
    if (matching) {
      setWorkspace((prev) => ({ ...prev, activeProjectId: matching.id }));
    }
    setActiveView('studio');
  };

  const handleCreateBuild = async (payload: {
    name: string;
    goal: string;
    modality: Modality;
    storagePolicy: StoragePolicy;
    features: string[];
  }) => {
    const res = await fetch('/api/agents/orchestrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Agent orchestration failed.');
    }

    const rawArch = data.architecture || {};
    const validPrecisions: Precision[] = ['fp32', 'bf16', 'fp16', 'int8', 'int4'];
    const precision: Precision = validPrecisions.includes(rawArch.precision)
      ? rawArch.precision
      : payload.modality === 'llm'
        ? 'int4'
        : 'fp16';

    const validMethods = ['scratch', 'lora', 'qlora', 'full_finetune'] as const;
    const trainingMethod = validMethods.includes(rawArch.trainingMethod)
      ? rawArch.trainingMethod
      : payload.modality === 'llm'
        ? 'qlora'
        : 'lora';

    const validFormats: ModelFormat[] = [
      'safetensors',
      'gguf',
      'onnx',
      'diffusers',
      'wav-pack',
      'webm-pack',
    ];
    const format: ModelFormat = validFormats.includes(rawArch.format)
      ? rawArch.format
      : payload.modality === 'image'
        ? 'diffusers'
        : payload.modality === 'audio'
          ? 'wav-pack'
          : payload.modality === 'video'
            ? 'webm-pack'
            : 'gguf';

    const paramCount = Math.max(0.5, Number(rawArch.parameterCountBillions) || 3);
    const batchSize = Math.max(1, Number(rawArch.batchSize) || 2);
    const vramEst = estimateVramRequirements({
      parameterCountBillions: paramCount,
      precision,
      trainingMethod,
      modality: payload.modality,
      batchSize,
    });
    const gpuMatch = matchBestGpuNode(vramEst.totalVramGb, workspace.gpuNodes);

    const architecture: ModelArchitecture = {
      backbone: String(rawArch.backbone || `${payload.modality.toUpperCase()} Custom Backbone`),
      parameterCountBillions: paramCount,
      contextOrResolution: String(rawArch.contextOrResolution || 'Standard'),
      precision,
      format,
      trainingMethod,
      layers: Math.max(4, Number(rawArch.layers) || 24),
      hiddenSize: Math.max(256, Number(rawArch.hiddenSize) || 2048),
      estimatedVramGb: vramEst.totalVramGb,
      recommendedGpu: gpuMatch.node?.name ?? 'Google Colab T4',
      systemInstruction: String(rawArch.systemInstruction || payload.goal),
      hyperparameters: {
        learningRate: String(rawArch.learningRate || '1e-4'),
        batchSize,
        epochs: Math.max(1, Number(rawArch.epochs) || 3),
        optimizer: String(rawArch.optimizer || 'adamw_8bit'),
        scheduler: String(rawArch.scheduler || 'cosine'),
      },
    };

    const now = new Date().toISOString();
    const projectId = `proj-${Date.now()}`;
    const datasetId = `ds-${Date.now()}`;
    const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model';

    const dsSizeGb = Math.max(2.5, estimateDatasetSizeGb(payload.modality, 1500));
    const ckptSizeGb = Math.max(1.8, Math.round(paramCount * (precision === 'int4' ? 0.6 : 1.9) * 10) / 10);

    const dsChoice = chooseDriveForArtifact(
      workspace.artifacts,
      dsSizeGb,
      'dataset',
      payload.storagePolicy
    );
    const ckptChoice = chooseDriveForArtifact(
      workspace.artifacts,
      ckptSizeGb,
      'checkpoint',
      payload.storagePolicy
    );

    const dsRows: DatasetRow[] = (Array.isArray(data.datasetRows) ? data.datasetRows : []).map(
      (r: { instruction: string; input?: string; output: string; modalityTag?: string }, i: number) => ({
        id: `row-${Date.now()}-${i}`,
        instruction: r.instruction,
        input: r.input ?? '',
        output: r.output,
        modalityTag: r.modalityTag || payload.modality,
      })
    );

    const newDataset: DatasetRecord = {
      id: datasetId,
      name: `${payload.name} Dataset`,
      projectId,
      modality: payload.modality,
      description: payload.goal,
      rows: dsRows,
      estimatedStorageGb: dsSizeGb,
      driveId: dsChoice.driveId,
      trainRatio: 0.8,
      valRatio: 0.1,
      createdAt: now,
      updatedAt: now,
    };

    const newArtifacts: StorageArtifact[] = [
      {
        id: `art-ds-${Date.now()}`,
        name: `${slug}-dataset-v1.jsonl`,
        projectId,
        kind: 'dataset',
        modality: payload.modality,
        format: 'JSONL',
        sizeGb: dsSizeGb,
        driveId: dsChoice.driveId,
        path: `${dsChoice.driveId === 'drive_a' ? '/DriveA' : '/DriveB'}/datasets/${slug}-dataset-v1.jsonl`,
        createdAt: now,
      },
      {
        id: `art-ck-${Date.now() + 1}`,
        name: `${slug}-v1.0.0.${format === 'gguf' ? 'gguf' : 'safetensors'}`,
        projectId,
        kind: 'checkpoint',
        modality: payload.modality,
        format: format.toUpperCase(),
        sizeGb: ckptSizeGb,
        driveId: ckptChoice.driveId,
        path: `${ckptChoice.driveId === 'drive_a' ? '/DriveA' : '/DriveB'}/checkpoints/${slug}-v1.0.0`,
        createdAt: now,
      },
    ];

    const files = generateProjectCodePackage({
      name: payload.name,
      modality: payload.modality,
      architecture,
      datasetName: newDataset.name,
      driveMountPath: `/content/drive/MyDrive/${DRIVE_SPECS[ckptChoice.driveId].label.replace(/\s+/g, '')}`,
    });

    const newProject: ProjectRecord = {
      id: projectId,
      name: payload.name,
      goal: payload.goal,
      modality: payload.modality,
      status: 'completed',
      storagePolicy: payload.storagePolicy,
      assignedDrive: ckptChoice.driveId,
      architecture,
      currentVersion: 'v1.0.0',
      versions: [
        {
          version: 'v1.0.0',
          createdAt: now,
          changelog: 'Initial autonomous multi-agent production blueprint.',
          systemInstruction: architecture.systemInstruction,
          architectureSummary: `${paramCount}B · ${precision} ${trainingMethod} · ${format}`,
          storageSizeGb: ckptSizeGb,
        },
      ],
      evaluations: [],
      agentLogs: (Array.isArray(data.agentSteps) ? data.agentSteps : []).map(
        (s: { agentId?: string; agentName: string; stage: string; summary: string }, i: number) => ({
          id: `log-${Date.now()}-${i}`,
          agentId: (s.agentId as AgentId) || 'orchestrator',
          agentName: s.agentName,
          stage: s.stage,
          status: 'completed',
          summary: s.summary,
          durationMs: 320 + i * 140,
          timestamp: now,
        })
      ),
      datasetId,
      files,
      features: payload.features,
      createdAt: now,
      updatedAt: now,
    };

    setWorkspace((prev) => ({
      ...prev,
      projects: [newProject, ...prev.projects],
      datasets: [newDataset, ...prev.datasets],
      artifacts: [...newArtifacts, ...prev.artifacts],
      activeProjectId: projectId,
    }));
    setStudioModality(payload.modality);
    setActiveView('pipeline');
  };

  const handleUpdateDatasetRows = (datasetId: string, rows: DatasetRow[]) => {
    setWorkspace((prev) => ({
      ...prev,
      datasets: prev.datasets.map((d) =>
        d.id === datasetId ? { ...d, rows, updatedAt: new Date().toISOString() } : d
      ),
    }));
  };

  const handleMoveArtifact = (artifactId: string, targetDrive: StorageDriveId) => {
    setWorkspace((prev) => ({
      ...prev,
      artifacts: prev.artifacts.map((a) => {
        if (a.id !== artifactId) return a;
        const prefix = targetDrive === 'drive_a' ? '/DriveA' : '/DriveB';
        const suffix = a.path.replace(/^\/Drive[AB]/, '');
        return { ...a, driveId: targetDrive, path: `${prefix}${suffix}` };
      }),
    }));
  };

  const handleApplyRebalance = (moves: Array<{ artifactId: string; to: StorageDriveId }>) => {
    const moveMap = new Map(moves.map((m) => [m.artifactId, m.to]));
    setWorkspace((prev) => ({
      ...prev,
      artifacts: prev.artifacts.map((a) => {
        const to = moveMap.get(a.id);
        if (!to) return a;
        const prefix = to === 'drive_a' ? '/DriveA' : '/DriveB';
        const suffix = a.path.replace(/^\/Drive[AB]/, '');
        return { ...a, driveId: to, path: `${prefix}${suffix}` };
      }),
    }));
  };

  const handleTogglePin = (artifactId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      artifacts: prev.artifacts.map((a) =>
        a.id === artifactId ? { ...a, pinned: !a.pinned } : a
      ),
    }));
  };

  const handleDeleteArtifact = (artifactId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      artifacts: prev.artifacts.filter((a) => a.id !== artifactId),
    }));
  };

  const handleAddArtifact = (artifact: StorageArtifact) => {
    setWorkspace((prev) => ({
      ...prev,
      artifacts: [artifact, ...prev.artifacts],
    }));
  };

  const handleAddEvaluation = (projectId: string, report: EvalReport) => {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              evaluations: [report, ...p.evaluations],
              versions: p.versions.map((v) =>
                v.version === p.currentVersion ? { ...v, evalScore: report.overallScore } : v
              ),
              updatedAt: new Date().toISOString(),
            }
          : p
      ),
    }));
  };

  const handleSaveVersion = (projectId: string, version: ModelVersion) => {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              currentVersion: version.version,
              architecture: {
                ...p.architecture,
                systemInstruction: version.systemInstruction,
              },
              versions: [version, ...p.versions],
              updatedAt: new Date().toISOString(),
            }
          : p
      ),
    }));
  };

  const handleRollbackVersion = (projectId: string, versionStr: string) => {
    setWorkspace((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== projectId) return p;
        const target = p.versions.find((v) => v.version === versionStr);
        if (!target) return p;
        return {
          ...p,
          currentVersion: target.version,
          architecture: {
            ...p.architecture,
            systemInstruction: target.systemInstruction,
          },
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
  };

  return (
    <div className="min-h-screen flex bg-[#0B1120] text-slate-100">
      <Sidebar
        activeView={activeView}
        onSelect={setActiveView}
        totalUsedGb={storageSummary.totalUsedGb}
        totalCapacityGb={storageSummary.totalCapacityGb}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 border-b border-[#1E2D4A] bg-[#0B1120]/95 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-300 hover:text-white rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap hidden sm:inline">
                ModelFoundry
              </span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-100 truncate">
                {VIEW_LABELS[activeView]}
              </span>
            </nav>
          </div>

          <button
            type="button"
            onClick={() => setNewBuildOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New AI Build
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeView === 'overview' && (
            <OverviewView
              workspace={workspace}
              onNavigate={setActiveView}
              onSelectProject={handleSelectProject}
              onOpenNewBuild={() => setNewBuildOpen(true)}
              onOpenStudioModality={handleOpenStudioModality}
            />
          )}

          {activeView === 'pipeline' && activeProject && (
            <PipelineView
              projects={workspace.projects}
              activeProject={activeProject}
              onSelectProject={(id) => handleSelectProject(id)}
              onOpenNewBuild={() => setNewBuildOpen(true)}
              onOpenStudio={() => {
                setStudioModality(activeProject.modality);
                setActiveView('studio');
              }}
            />
          )}

          {activeView === 'datasets' && (
            <DatasetsView
              datasets={workspace.datasets}
              activeDatasetId={activeProject?.datasetId ?? workspace.datasets[0]?.id ?? ''}
              onSelectDataset={(datasetId) => {
                const ds = workspace.datasets.find((d) => d.id === datasetId);
                if (ds) handleSelectProject(ds.projectId);
              }}
              onUpdateDatasetRows={handleUpdateDatasetRows}
            />
          )}

          {activeView === 'storage' && (
            <StorageView
              artifacts={workspace.artifacts}
              projects={workspace.projects}
              defaultPolicy={workspace.defaultStoragePolicy}
              onChangePolicy={(policy) =>
                setWorkspace((prev) => ({ ...prev, defaultStoragePolicy: policy }))
              }
              onMoveArtifact={handleMoveArtifact}
              onTogglePin={handleTogglePin}
              onDeleteArtifact={handleDeleteArtifact}
              onAddArtifact={handleAddArtifact}
              onApplyRebalance={handleApplyRebalance}
            />
          )}

          {activeView === 'studio' && (
            <StudioView
              projects={workspace.projects}
              datasets={workspace.datasets}
              initialModality={studioModality}
              activeProjectId={workspace.activeProjectId}
              onSelectProject={(id) => handleSelectProject(id)}
            />
          )}

          {activeView === 'universe' && (
            <UniverseView
              projects={workspace.projects}
              onOpenProject={(id) => handleSelectProject(id, 'pipeline')}
            />
          )}

          {activeView === 'evolution' && activeProject && (
            <EvolutionView
              projects={workspace.projects}
              activeProject={activeProject}
              onSelectProject={(id) => handleSelectProject(id)}
              onAddEvaluation={handleAddEvaluation}
              onSaveVersion={handleSaveVersion}
              onRollbackVersion={handleRollbackVersion}
            />
          )}
        </main>
      </div>

      <NewBuildModal
        open={newBuildOpen}
        onClose={() => setNewBuildOpen(false)}
        defaultStoragePolicy={workspace.defaultStoragePolicy}
        onCreate={handleCreateBuild}
      />
    </div>
  );
}
