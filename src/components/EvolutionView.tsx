import { useState, type FormEvent } from 'react';
import { Loader2, RotateCcw, TrendingUp } from 'lucide-react';
import type { EvalReport, ModelVersion, ProjectRecord } from '../types/foundry';

interface EvolutionViewProps {
  projects: ProjectRecord[];
  activeProject: ProjectRecord;
  onSelectProject: (id: string) => void;
  onAddEvaluation: (projectId: string, report: EvalReport) => void;
  onSaveVersion: (projectId: string, version: ModelVersion) => void;
  onRollbackVersion: (projectId: string, version: string) => void;
}

export function EvolutionView({
  projects,
  activeProject,
  onSelectProject,
  onAddEvaluation,
  onSaveVersion,
  onRollbackVersion,
}: EvolutionViewProps) {
  const [testPrompt, setTestPrompt] = useState(
    'Provide a concise, accurate explanation of how this model handles user requests and edge cases.'
  );
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);

  const [newInstruction, setNewInstruction] = useState(activeProject.architecture.systemInstruction);
  const [changelog, setChangelog] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleEvaluate = async (e: FormEvent) => {
    e.preventDefault();
    setEvalError(null);
    setStatusMsg(null);
    setEvaluating(true);
    try {
      const res = await fetch('/api/evolution/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelName: activeProject.name,
          modality: activeProject.modality,
          systemInstruction: activeProject.architecture.systemInstruction,
          testPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Evaluation failed.');
      const report: EvalReport = {
        id: `eval-${Date.now()}`,
        version: activeProject.currentVersion,
        timestamp: new Date().toISOString(),
        testPrompt,
        modelResponse: data.modelResponse,
        overallScore: data.overallScore,
        metrics: data.metrics || [],
        recommendations: data.recommendations || [],
        passed: Boolean(data.passed),
      };
      onAddEvaluation(activeProject.id, report);
      setStatusMsg(`QA Judge scored ${activeProject.currentVersion}: ${report.overallScore}/100.`);
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleCreateVersion = (e: FormEvent) => {
    e.preventDefault();
    if (!changelog.trim()) {
      setEvalError('Enter a short changelog before saving a new version.');
      return;
    }
    const parts = activeProject.currentVersion.replace(/^v/, '').split('.').map(Number);
    const nextVersion = `v${parts[0] || 1}.${(parts[1] || 0) + 1}.0`;
    const latestEval = activeProject.evaluations[0];
    onSaveVersion(activeProject.id, {
      version: nextVersion,
      createdAt: new Date().toISOString(),
      changelog: changelog.trim(),
      systemInstruction: newInstruction.trim() || activeProject.architecture.systemInstruction,
      architectureSummary: `${activeProject.architecture.parameterCountBillions}B · ${activeProject.architecture.precision} · ${activeProject.architecture.format}`,
      storageSizeGb: activeProject.versions[0]?.storageSizeGb ?? 4.5,
      evalScore: latestEval?.overallScore,
    });
    setChangelog('');
    setEvalError(null);
    setStatusMsg(`Saved model snapshot ${nextVersion}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">AI Evolution Engine</h1>
          <p className="text-sm text-slate-400 mt-1">
            Run QA rubric evaluations, iterate model instructions, and safely roll back between versions.
          </p>
        </div>
        <select
          aria-label="Select model for evolution"
          value={activeProject.id}
          onChange={(e) => {
            const p = projects.find((x) => x.id === e.target.value);
            onSelectProject(e.target.value);
            if (p) setNewInstruction(p.architecture.systemInstruction);
          }}
          className="px-3 py-2 text-sm rounded-md bg-[#111A2E] border border-[#243656] text-slate-100"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.currentVersion})
            </option>
          ))}
        </select>
      </div>

      {statusMsg && (
        <div className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-sm text-emerald-200">
          {statusMsg}
        </div>
      )}
      {evalError && (
        <div className="rounded-md bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-sm text-red-200">
          {evalError}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleEvaluate}
          className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-white">
              Run QA Judge Evaluation
            </h2>
          </div>
          <div>
            <label htmlFor="eval-prompt" className="block text-xs text-slate-400 mb-1.5">
              Benchmark Prompt
            </label>
            <textarea
              id="eval-prompt"
              rows={3}
              value={testPrompt}
              onChange={(e) => setTestPrompt(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            />
          </div>
          <button
            type="submit"
            disabled={evaluating}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md"
          >
            {evaluating && <Loader2 className="h-4 w-4 animate-spin" />}
            {evaluating ? 'Evaluating...' : `Evaluate ${activeProject.currentVersion}`}
          </button>
        </form>

        <form
          onSubmit={handleCreateVersion}
          className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-white">
            Promote New Model Version
          </h2>
          <div>
            <label htmlFor="ver-inst" className="block text-xs text-slate-400 mb-1.5">
              System Instruction Update
            </label>
            <textarea
              id="ver-inst"
              rows={3}
              value={newInstruction}
              onChange={(e) => setNewInstruction(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
            />
          </div>
          <div className="flex items-center gap-3">
            <input
              type="text"
              aria-label="Version changelog"
              value={changelog}
              onChange={(e) => setChangelog(e.target.value)}
              placeholder="What improved in this version?"
              className="flex-1 px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-slate-100 bg-[#0B1120] hover:bg-[#16223B] border border-[#243656] rounded-md whitespace-nowrap"
            >
              Save Snapshot
            </button>
          </div>
        </form>
      </div>

      {/* Latest Eval Reports */}
      {activeProject.evaluations.length > 0 && (
        <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#1E2D4A]">
            <h3 className="font-display text-sm font-semibold text-white">Evaluation Reports</h3>
          </div>
          <div className="divide-y divide-[#1E2D4A]">
            {activeProject.evaluations.map((rep) => (
              <div key={rep.id} className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-white">
                    {rep.version} · {rep.passed ? 'Passed' : 'Needs Improvement'}
                  </p>
                  <p className="font-mono tabular-nums text-base font-semibold text-sky-400">
                    {rep.overallScore} / 100
                  </p>
                </div>
                <p className="text-xs text-slate-400">{rep.testPrompt}</p>
                <div className="grid sm:grid-cols-3 gap-3 pt-1">
                  {rep.metrics.map((m) => (
                    <div key={m.criterion} className="bg-[#0B1120] border border-[#1E2D4A] rounded p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300">{m.criterion}</span>
                        <span className="font-mono tabular-nums text-sky-300">{m.score}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">{m.note}</p>
                    </div>
                  ))}
                </div>
                {rep.recommendations.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                    {rep.recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Version History & Rollback */}
      <section className="rounded-lg border border-[#1E2D4A] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1E2D4A]">
          <h3 className="font-display text-sm font-semibold text-white">Version History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#1E2D4A] bg-[#0D1526] text-xs text-slate-400">
                <th className="py-3 px-5">Version</th>
                <th className="py-3 px-4">Changelog</th>
                <th className="py-3 px-4">Architecture</th>
                <th className="py-3 px-4 text-right">QA Score</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2D4A]">
              {activeProject.versions.map((ver) => {
                const isCurrent = ver.version === activeProject.currentVersion;
                return (
                  <tr key={ver.version} className="hover:bg-[#16223B]/50">
                    <td className="py-3 px-5 font-mono tabular-nums text-xs text-slate-100">
                      {ver.version} {isCurrent ? '· Active' : ''}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">{ver.changelog}</td>
                    <td className="py-3 px-4 text-xs text-slate-400">{ver.architectureSummary}</td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-sky-400">
                      {ver.evalScore !== undefined ? `${ver.evalScore}/100` : '—'}
                    </td>
                    <td className="py-3 px-5 text-right">
                      {!isCurrent && (
                        <button
                          type="button"
                          onClick={() => {
                            onRollbackVersion(activeProject.id, ver.version);
                            setNewInstruction(ver.systemInstruction);
                            setStatusMsg(`Rolled back ${activeProject.name} to ${ver.version}.`);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-200 bg-[#0B1120] hover:bg-[#1B2B4A] border border-[#243656] rounded"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Rollback
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
