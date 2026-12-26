export type Modality = 'llm' | 'image' | 'audio' | 'video';

export type StorageDriveId = 'drive_a' | 'drive_b';

export type StoragePolicy = 'balanced' | 'split_by_type' | 'prefer_a' | 'prefer_b';

export type ArtifactKind = 'dataset' | 'checkpoint' | 'media' | 'code' | 'logs';

export type Precision = 'fp32' | 'bf16' | 'fp16' | 'int8' | 'int4';

export type ModelFormat = 'safetensors' | 'gguf' | 'onnx' | 'diffusers' | 'wav-pack' | 'webm-pack';

export type ProjectStatus = 'draft' | 'running' | 'completed' | 'failed';

export type AgentId =
  | 'orchestrator'
  | 'research'
  | 'architect'
  | 'data'
  | 'developer'
  | 'trainer'
  | 'qa'
  | 'security'
  | 'deploy';

export type NavView =
  | 'overview'
  | 'pipeline'
  | 'datasets'
  | 'storage'
  | 'studio'
  | 'universe'
  | 'evolution';

export interface AgentDefinition {
  id: AgentId;
  name: string;
  role: string;
  specialty: string;
  modelTier: string;
  responsibilities: string[];
}

export interface AgentStepLog {
  id: string;
  agentId: AgentId;
  agentName: string;
  stage: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  summary: string;
  output?: string;
  durationMs?: number;
  timestamp: string;
}

export interface DatasetRow {
  id: string;
  instruction: string;
  input?: string;
  output: string;
  modalityTag: string;
  qualityNote?: string;
}

export interface DatasetRecord {
  id: string;
  name: string;
  projectId: string;
  modality: Modality;
  description: string;
  rows: DatasetRow[];
  estimatedStorageGb: number;
  driveId: StorageDriveId;
  trainRatio: number;
  valRatio: number;
  createdAt: string;
  updatedAt: string;
}

export interface StorageArtifact {
  id: string;
  name: string;
  projectId: string;
  kind: ArtifactKind;
  modality: Modality;
  format: string;
  sizeGb: number;
  driveId: StorageDriveId;
  path: string;
  createdAt: string;
  pinned?: boolean;
}

export interface ModelArchitecture {
  backbone: string;
  parameterCountBillions: number;
  contextOrResolution: string;
  precision: Precision;
  format: ModelFormat;
  trainingMethod: 'scratch' | 'lora' | 'qlora' | 'full_finetune';
  layers: number;
  hiddenSize: number;
  estimatedVramGb: number;
  recommendedGpu: string;
  systemInstruction: string;
  hyperparameters: {
    learningRate: string;
    batchSize: number;
    epochs: number;
    optimizer: string;
    scheduler: string;
  };
}

export interface ModelEvalMetric {
  criterion: string;
  score: number;
  note: string;
}

export interface EvalReport {
  id: string;
  version: string;
  timestamp: string;
  testPrompt: string;
  modelResponse: string;
  overallScore: number;
  metrics: ModelEvalMetric[];
  recommendations: string[];
  passed: boolean;
}

export interface ModelVersion {
  version: string;
  createdAt: string;
  changelog: string;
  systemInstruction: string;
  architectureSummary: string;
  storageSizeGb: number;
  evalScore?: number;
}

export interface GeneratedFiles {
  trainPy: string;
  inferPy: string;
  configJson: string;
  dockerfile: string;
  notebookJson: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  goal: string;
  modality: Modality;
  status: ProjectStatus;
  storagePolicy: StoragePolicy;
  assignedDrive: StorageDriveId;
  architecture: ModelArchitecture;
  currentVersion: string;
  versions: ModelVersion[];
  evaluations: EvalReport[];
  agentLogs: AgentStepLog[];
  datasetId: string;
  files: GeneratedFiles;
  features: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GpuNode {
  id: string;
  name: string;
  provider: string;
  vramGb: number;
  ramGb: number;
  tier: 'Free' | 'Local' | 'Cloud';
  availability: 'Available' | 'Busy' | 'Standby';
  hourlyRateLabel: string;
}

export interface StoryboardScene {
  id: string;
  title: string;
  durationSec: number;
  narration: string;
  visualPrompt: string;
  cameraMotion: 'zoom-in' | 'pan-left' | 'pan-right' | 'orbit' | 'static';
  primaryColor: string;
  secondaryColor: string;
  overlayCaption: string;
}

export interface VideoStoryboard {
  title: string;
  aspectRatio: '16:9' | '9:16';
  fps: number;
  mood: string;
  scenes: StoryboardScene[];
}

export interface WorkspaceState {
  projects: ProjectRecord[];
  datasets: DatasetRecord[];
  artifacts: StorageArtifact[];
  gpuNodes: GpuNode[];
  activeProjectId: string;
  defaultStoragePolicy: StoragePolicy;
}
