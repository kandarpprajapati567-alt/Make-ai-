import { useState, type FormEvent } from 'react';
import { ArrowLeftRight, HardDrive, Pin, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import {
  DRIVE_SPECS,
  canMoveArtifact,
  chooseDriveForArtifact,
  computeStorageSummary,
  formatStorageGb,
  planRebalanceMoves,
} from '../lib/storageFederation';
import type {
  ArtifactKind,
  Modality,
  ProjectRecord,
  StorageArtifact,
  StorageDriveId,
  StoragePolicy,
} from '../types/foundry';

interface StorageViewProps {
  artifacts: StorageArtifact[];
  projects: ProjectRecord[];
  defaultPolicy: StoragePolicy;
  onChangePolicy: (policy: StoragePolicy) => void;
  onMoveArtifact: (artifactId: string, targetDrive: StorageDriveId) => void;
  onTogglePin: (artifactId: string) => void;
  onDeleteArtifact: (artifactId: string) => void;
  onAddArtifact: (artifact: StorageArtifact) => void;
  onApplyRebalance: (moves: Array<{ artifactId: string; to: StorageDriveId }>) => void;
}

const STORAGE_IMG = '/src/assets/images/storage_cluster_visual_1798284405632.jpg';

export function StorageView({
  artifacts,
  projects,
  defaultPolicy,
  onChangePolicy,
  onMoveArtifact,
  onTogglePin,
  onDeleteArtifact,
  onAddArtifact,
  onApplyRebalance,
}: StorageViewProps) {
  const [driveFilter, setDriveFilter] = useState<'all' | StorageDriveId>('all');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<ArtifactKind>('dataset');
  const [newModality, setNewModality] = useState<Modality>('llm');
  const [newSizeGb, setNewSizeGb] = useState('12');

  const summary = computeStorageSummary(artifacts);
  const proposedMoves = planRebalanceMoves(artifacts, 15);

  const filtered = artifacts.filter((a) => {
    if (driveFilter !== 'all' && a.driveId !== driveFilter) return false;
    if (
      search.trim() &&
      !`${a.name} ${a.kind} ${a.modality} ${a.format}`.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleMove = (artifactId: string, targetDrive: StorageDriveId) => {
    setError(null);
    const check = canMoveArtifact(artifacts, artifactId, targetDrive);
    if (!check.ok) {
      setError(check.reason || 'Move blocked.');
      return;
    }
    onMoveArtifact(artifactId, targetDrive);
    setFeedback(`Moved artifact to ${DRIVE_SPECS[targetDrive].label}.`);
  };

  const handleRebalance = () => {
    setError(null);
    if (proposedMoves.length === 0) {
      setFeedback('Both 400 GB drives are already balanced within threshold.');
      return;
    }
    onApplyRebalance(proposedMoves.map((m) => ({ artifactId: m.artifactId, to: m.to })));
    setFeedback(`Auto-rebalanced ${proposedMoves.length} artifact(s) across Cloud Drive A & B.`);
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    const size = Number(newSizeGb);
    if (!newName.trim()) {
      setError('Enter an artifact filename.');
      return;
    }
    if (!Number.isFinite(size) || size <= 0) {
      setError('Enter a valid size in GB greater than 0.');
      return;
    }
    const choice = chooseDriveForArtifact(artifacts, size, newKind, defaultPolicy);
    if (!choice.fits) {
      setError(
        `Neither 400 GB drive has ${formatStorageGb(size)} free. Free space or rebalance first.`
      );
      return;
    }
    const folder = newKind === 'checkpoint' ? 'checkpoints' : newKind === 'media' ? 'media' : `${newKind}s`;
    const prefix = choice.driveId === 'drive_a' ? '/DriveA' : '/DriveB';
    const created: StorageArtifact = {
      id: `art-${Date.now()}`,
      name: newName.trim(),
      projectId: projects[0]?.id ?? 'custom',
      kind: newKind,
      modality: newModality,
      format: newKind === 'checkpoint' ? 'Safetensors' : newKind === 'dataset' ? 'JSONL' : 'Archive',
      sizeGb: Math.round(size * 100) / 100,
      driveId: choice.driveId,
      path: `${prefix}/${folder}/${newName.trim()}`,
      createdAt: new Date().toISOString(),
    };
    onAddArtifact(created);
    setNewName('');
    setFeedback(
      `Allocated "${created.name}" (${formatStorageGb(created.sizeGb)}) to ${DRIVE_SPECS[choice.driveId].label}${
        choice.fallbackUsed ? ' (automatic failover)' : ''
      }.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Dual 400 GB Cloud Storage Federation
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Unified 800 GB catalogue across two cloud storage accounts with automatic shard routing and rebalancing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="Default routing policy"
            value={defaultPolicy}
            onChange={(e) => onChangePolicy(e.target.value as StoragePolicy)}
            className="px-3 py-2 text-xs rounded-md bg-[#111A2E] border border-[#243656] text-slate-100"
          >
            <option value="split_by_type">Policy: Split (Datasets A / Weights B)</option>
            <option value="balanced">Policy: Auto-Balance Free Space</option>
            <option value="prefer_a">Policy: Prefer Drive A</option>
            <option value="prefer_b">Policy: Prefer Drive B</option>
          </select>
          <button
            type="button"
            onClick={handleRebalance}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Auto-Rebalance ({proposedMoves.length})
          </button>
        </div>
      </div>

      {/* Dual Drive Overview Cards */}
      <section className="grid lg:grid-cols-12 gap-5 items-stretch">
        {[summary.driveA, summary.driveB].map((d) => {
          const spec = DRIVE_SPECS[d.id];
          return (
            <div
              key={d.id}
              className="lg:col-span-4 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    <h2 className="font-display text-base font-semibold text-white">{spec.label}</h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-sky-400">
                    {d.utilizationPct.toFixed(1)}%
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {spec.accountHint} · {spec.primaryRole}
                </p>

                <div className="mt-4 h-2.5 rounded-full bg-[#0B1120] border border-[#1E2D4A] overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      d.utilizationPct > 85 ? 'bg-amber-500' : 'bg-sky-500'
                    }`}
                    style={{ width: `${d.utilizationPct}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-slate-200">{formatStorageGb(d.usedGb)} used</span>
                  <span className="text-slate-400">{formatStorageGb(d.freeGb)} free / 400 GB</span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#1E2D4A] grid grid-cols-3 gap-2 text-xs">
                <div>
                  <p className="text-slate-500">Datasets</p>
                  <p className="font-mono tabular-nums text-slate-200">{formatStorageGb(d.byKind.dataset)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Weights</p>
                  <p className="font-mono tabular-nums text-slate-200">{formatStorageGb(d.byKind.checkpoint)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Media/Code</p>
                  <p className="font-mono tabular-nums text-slate-200">
                    {formatStorageGb(d.byKind.media + d.byKind.code)}
                  </p>
                </div>
              </div>
            </div>
          );
        })}

        <div className="lg:col-span-4 relative rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden min-h-[190px] flex flex-col justify-end p-5">
          <img
            src={STORAGE_IMG}
            alt="Dual cloud storage hardware cluster"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080D1A] via-[#0B1120]/70 to-transparent" />
          <div className="relative z-10">
            <p className="text-xs text-sky-300">Unified Pool Balance</p>
            <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-white">
              {formatStorageGb(summary.totalUsedGb)} / {summary.totalCapacityGb} GB
            </p>
            <p className="mt-1 text-xs text-slate-300 font-mono tabular-nums">
              {formatStorageGb(summary.totalFreeGb)} free · Imbalance {formatStorageGb(summary.imbalanceGb)}
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <div className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-sm text-emerald-200">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-md bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Allocate New Artifact */}
      <form
        onSubmit={handleAdd}
        className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 grid sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-4">
          <label htmlFor="art-name" className="block text-xs text-slate-400 mb-1">
            Register New Artifact / Shard
          </label>
          <input
            id="art-name"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g., hindi-vision-shard-02.tar"
            className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="art-kind" className="block text-xs text-slate-400 mb-1">
            Type
          </label>
          <select
            id="art-kind"
            value={newKind}
            onChange={(e) => setNewKind(e.target.value as ArtifactKind)}
            className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
          >
            <option value="dataset">Dataset</option>
            <option value="checkpoint">Checkpoint</option>
            <option value="media">Media</option>
            <option value="code">Code</option>
            <option value="logs">Logs</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="art-mod" className="block text-xs text-slate-400 mb-1">
            Modality
          </label>
          <select
            id="art-mod"
            value={newModality}
            onChange={(e) => setNewModality(e.target.value as Modality)}
            className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
          >
            <option value="llm">LLM</option>
            <option value="image">Image</option>
            <option value="audio">Audio</option>
            <option value="video">Video</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="art-size" className="block text-xs text-slate-400 mb-1">
            Size (GB)
          </label>
          <input
            id="art-size"
            type="number"
            step="0.1"
            min="0.1"
            max="400"
            value={newSizeGb}
            onChange={(e) => setNewSizeGb(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Allocate
          </button>
        </div>
      </form>

      {/* Unified Catalogue Table */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5 border-b border-[#1E2D4A]">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[#0B1120] border border-[#1E2D4A] w-fit">
            {(['all', 'drive_a', 'drive_b'] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setDriveFilter(id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  driveFilter === id
                    ? 'bg-[#1A2A48] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {id === 'all' ? 'All Drives (800 GB)' : id === 'drive_a' ? 'Drive A' : 'Drive B'}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search storage catalogue"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter artifacts..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#1E2D4A] bg-[#0D1526] text-xs text-slate-400">
                <th className="py-3 px-5">Artifact</th>
                <th className="py-3 px-4">Type / Modality</th>
                <th className="py-3 px-4">Drive Location</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D4A]">
              {filtered.map((a) => {
                const targetDrive: StorageDriveId = a.driveId === 'drive_a' ? 'drive_b' : 'drive_a';
                return (
                  <tr key={a.id} className="hover:bg-[#16223B]/50 transition-colors">
                    <td className="py-3 px-5">
                      <p className="text-xs font-medium text-slate-100 font-mono">{a.name}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{a.path}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300 capitalize">
                      {a.kind} · {a.modality} · {a.format}
                    </td>
                    <td className="py-3 px-4 text-xs text-sky-300 whitespace-nowrap">
                      {a.driveId === 'drive_a' ? 'Drive A' : 'Drive B'}
                      {a.pinned ? ' · Pinned' : ''}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-100 text-right whitespace-nowrap">
                      {formatStorageGb(a.sizeGb)}
                    </td>
                    <td className="py-3 px-5">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleMove(a.id, targetDrive)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 bg-[#0B1120] hover:bg-[#1B2B4A] border border-[#243656] rounded whitespace-nowrap"
                        >
                          <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                          Move to {targetDrive === 'drive_a' ? 'A' : 'B'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onTogglePin(a.id)}
                          aria-label={a.pinned ? `Unpin ${a.name}` : `Pin ${a.name}`}
                          className={`p-1.5 rounded border ${
                            a.pinned
                              ? 'text-sky-300 border-sky-500/50 bg-sky-500/10'
                              : 'text-slate-500 border-transparent hover:text-slate-200'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteArtifact(a.id)}
                          aria-label={`Delete ${a.name}`}
                          className="p-1.5 text-slate-500 hover:text-red-400 rounded"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-400">
              No storage artifacts match your current filter.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
