import { useState, type FormEvent } from 'react';
import { Download, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  calculateDatasetQuality,
  deduplicateRows,
  serializeToCsv,
  serializeToJsonl,
  splitDataset,
} from '../lib/datasetUtils';
import { downloadTextFile } from '../utils/browserUtils';
import type { DatasetRecord, DatasetRow } from '../types/foundry';

interface DatasetsViewProps {
  datasets: DatasetRecord[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onUpdateDatasetRows: (datasetId: string, rows: DatasetRow[]) => void;
}

export function DatasetsView({
  datasets,
  activeDatasetId,
  onSelectDataset,
  onUpdateDatasetRows,
}: DatasetsViewProps) {
  const dataset = datasets.find((d) => d.id === activeDatasetId) ?? datasets[0];
  const [goal, setGoal] = useState('');
  const [count, setCount] = useState(4);
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newInstruction, setNewInstruction] = useState('');
  const [newInput, setNewInput] = useState('');
  const [newOutput, setNewOutput] = useState('');

  if (!dataset) {
    return (
      <div className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-10 text-center text-slate-400">
        No datasets found yet. Launch a new AI build to create one automatically.
      </div>
    );
  }

  const quality = calculateDatasetQuality(dataset.rows);
  const splits = splitDataset(dataset.rows, dataset.trainRatio, dataset.valRatio);

  const handleSynthesize = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const topic = goal.trim() || dataset.description;
    setGenerating(true);
    try {
      const res = await fetch('/api/datasets/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: topic,
          modality: dataset.modality,
          count,
          existingInstructions: dataset.rows.map((r) => r.instruction),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Dataset generation failed.');
      }
      const created: DatasetRow[] = (data.rows || []).map(
        (r: { instruction: string; input?: string; output: string; modalityTag?: string }, i: number) => ({
          id: `syn-${Date.now()}-${i}`,
          instruction: r.instruction,
          input: r.input ?? '',
          output: r.output,
          modalityTag: r.modalityTag || dataset.modality,
        })
      );
      if (created.length === 0) {
        throw new Error('Data Agent returned 0 rows. Please refine your prompt.');
      }
      onUpdateDatasetRows(dataset.id, [...created, ...dataset.rows]);
      setGoal('');
      setStatusMsg(`Added ${created.length} new rows curated by Data Agent.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate rows.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddManual = (e: FormEvent) => {
    e.preventDefault();
    if (!newInstruction.trim() || !newOutput.trim()) {
      setErrorMsg('Instruction and target output are both required.');
      return;
    }
    setErrorMsg(null);
    const row: DatasetRow = {
      id: `man-${Date.now()}`,
      instruction: newInstruction.trim(),
      input: newInput.trim(),
      output: newOutput.trim(),
      modalityTag: `${dataset.modality}-manual`,
    };
    onUpdateDatasetRows(dataset.id, [row, ...dataset.rows]);
    setNewInstruction('');
    setNewInput('');
    setNewOutput('');
    setStatusMsg('Added 1 manual training sample.');
  };

  const handleDedup = () => {
    const { cleaned, removedCount } = deduplicateRows(dataset.rows);
    onUpdateDatasetRows(dataset.id, cleaned);
    setStatusMsg(
      removedCount > 0
        ? `Removed ${removedCount} duplicate or empty row(s).`
        : 'Dataset is already clean with zero duplicates.'
    );
  };

  const handleDeleteRow = (rowId: string) => {
    onUpdateDatasetRows(
      dataset.id,
      dataset.rows.filter((r) => r.id !== rowId)
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Autonomous Dataset Curator
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Synthesize, deduplicate, split, and export JSONL/CSV datasets routed to federated Drive storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label htmlFor="dataset-select" className="sr-only">
            Select dataset
          </label>
          <select
            id="dataset-select"
            value={dataset.id}
            onChange={(e) => onSelectDataset(e.target.value)}
            className="px-3 py-2 text-sm rounded-md bg-[#111A2E] border border-[#243656] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.rows.length} rows)
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${dataset.id}.jsonl`,
                serializeToJsonl(dataset.rows),
                'application/x-ndjson'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#111A2E] hover:bg-[#16223B] border border-[#243656] rounded-md whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSONL
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(`${dataset.id}.csv`, serializeToCsv(dataset.rows), 'text/csv')
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#111A2E] hover:bg-[#16223B] border border-[#243656] rounded-md whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Quality & Split Strip */}
      <section className="grid sm:grid-cols-4 border border-[#1E2D4A] rounded-lg bg-[#111A2E] divide-y sm:divide-y-0 sm:divide-x divide-[#1E2D4A]">
        <div className="p-4">
          <p className="text-xs text-slate-400">Total Records</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
            {quality.totalRows}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 capitalize">
            {dataset.modality} · {dataset.driveId === 'drive_a' ? 'Drive A' : 'Drive B'}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Unique Ratio</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
            {quality.uniqueRatioPct}%
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {quality.duplicateCount} duplicate(s)
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Avg Output Length</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
            {quality.avgOutputLength} chars
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Est. shard {dataset.estimatedStorageGb.toFixed(1)} GB
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-400">Train / Val / Test Split</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-white mt-1">
            {splits.train.length} / {splits.val.length} / {splits.test.length}
          </p>
          <button
            type="button"
            onClick={handleDedup}
            className="mt-1 text-xs font-medium text-sky-400 hover:text-sky-300"
          >
            Clean Duplicates
          </button>
        </div>
      </section>

      {statusMsg && (
        <div className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-sm text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-md bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-sm text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Two-Column Actions: AI Data Agent Synthesis + Manual Entry */}
      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSynthesize}
          className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-white">
              Synthesize Rows with Data Agent
            </h2>
          </div>
          <div>
            <label htmlFor="synth-goal" className="block text-xs text-slate-400 mb-1.5">
              Topic or domain instructions
            </label>
            <textarea
              id="synth-goal"
              rows={3}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder={`Optional focus (default: ${dataset.description})`}
              className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="synth-count" className="text-xs text-slate-400">
                Rows
              </label>
              <select
                id="synth-count"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
              >
                <option value={3}>3 rows</option>
                <option value={4}>4 rows</option>
                <option value={6}>6 rows</option>
                <option value={8}>8 rows</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md whitespace-nowrap"
            >
              {generating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {generating ? 'Synthesizing...' : 'Generate Dataset Rows'}
            </button>
          </div>
        </form>

        <form
          onSubmit={handleAddManual}
          className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-white">Add Manual Record</h2>
          </div>
          <input
            type="text"
            aria-label="Instruction prompt"
            value={newInstruction}
            onChange={(e) => setNewInstruction(e.target.value)}
            placeholder="Instruction / prompt"
            className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <input
            type="text"
            aria-label="Optional context input"
            value={newInput}
            onChange={(e) => setNewInput(e.target.value)}
            placeholder="Optional context / metadata (aspect, voice, tone)"
            className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <textarea
            rows={2}
            aria-label="Target output"
            value={newOutput}
            onChange={(e) => setNewOutput(e.target.value)}
            placeholder="Target model output"
            className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-slate-100 bg-[#0B1120] hover:bg-[#16223B] border border-[#243656] rounded-md"
            >
              Append Row
            </button>
          </div>
        </form>
      </div>

      {/* Records Table */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1E2D4A] flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-white">{dataset.name}</h3>
          <span className="text-xs text-slate-400 font-mono tabular-nums">
            {dataset.rows.length} rows
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#1E2D4A] bg-[#0D1526] text-xs text-slate-400">
                <th className="py-3 px-5">Instruction</th>
                <th className="py-3 px-4">Target Output</th>
                <th className="py-3 px-4">Tag</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D4A]">
              {dataset.rows.map((row) => (
                <tr key={row.id} className="align-top hover:bg-[#16223B]/50">
                  <td className="py-3.5 px-5 max-w-xs">
                    <p className="text-slate-100 text-xs font-medium leading-relaxed">
                      {row.instruction}
                    </p>
                    {row.input && (
                      <p className="text-[11px] text-slate-500 mt-1">{row.input}</p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 max-w-lg">
                    <p className="text-slate-300 text-xs leading-relaxed whitespace-pre-wrap">
                      {row.output}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-400 whitespace-nowrap">
                    {row.modalityTag}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      aria-label={`Delete row ${row.instruction.slice(0, 24)}`}
                      onClick={() => handleDeleteRow(row.id)}
                      className="p-1.5 text-slate-500 hover:text-red-400 rounded-md"
                    >
                      <Trash2 className="h-4 w-4" />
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
