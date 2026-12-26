import { useState, type FormEvent } from 'react';
import { Loader2, X } from 'lucide-react';
import type { Modality, StoragePolicy } from '../types/foundry';

interface NewBuildModalProps {
  open: boolean;
  onClose: () => void;
  defaultStoragePolicy: StoragePolicy;
  onCreate: (payload: {
    name: string;
    goal: string;
    modality: Modality;
    storagePolicy: StoragePolicy;
    features: string[];
  }) => Promise<void>;
}

const FEATURE_OPTIONS: Record<Modality, string[]> = {
  llm: ['Streaming Chat', 'Code Synthesis', 'JSON Structured Output', 'Hinglish Support'],
  image: ['Vector SVG Output', 'SDXL/Flux Prompt Spec', 'Diffusers LoRA', 'Multi-Aspect Framing'],
  audio: ['Live 24kHz WAV TTS', 'Dual-Speaker Dialogue', 'Audio Transcription', 'Ambient Synth'],
  video: ['AI Storyboard Director', 'Live WebM Renderer', 'Camera Motion Curves', 'CogVideoX Script'],
};

const MODALITY_LABELS: Record<Modality, string> = {
  llm: 'Language (LLM)',
  image: 'Image Model',
  audio: 'Audio & Voice',
  video: 'Video Model',
};

export function NewBuildModal({
  open,
  onClose,
  defaultStoragePolicy,
  onCreate,
}: NewBuildModalProps) {
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [modality, setModality] = useState<Modality>('llm');
  const [storagePolicy, setStoragePolicy] = useState<StoragePolicy>(defaultStoragePolicy);
  const [features, setFeatures] = useState<string[]>(FEATURE_OPTIONS.llm.slice(0, 2));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleModalityChange = (next: Modality) => {
    setModality(next);
    setFeatures(FEATURE_OPTIONS[next].slice(0, 2));
  };

  const toggleFeature = (feat: string) => {
    setFeatures((prev) =>
      prev.includes(feat) ? prev.filter((f) => f !== feat) : [...prev, feat]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !goal.trim()) {
      setError('Please enter both a model name and your build instructions.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim(),
        goal: goal.trim(),
        modality,
        storagePolicy,
        features,
      });
      setName('');
      setGoal('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start agent build.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-build-title"
    >
      <div className="w-full max-w-2xl rounded-lg bg-[#111A2E] border border-[#243656] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1E2D4A]">
          <div>
            <h2 id="new-build-title" className="text-lg font-semibold text-slate-100">
              Launch Autonomous AI Build
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Chief Orchestrator will assign agents to design architecture, generate datasets, and allocate storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            disabled={submitting}
            className="p-1.5 text-slate-400 hover:text-white rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div>
            <label htmlFor="build-name" className="block text-sm font-medium text-slate-200 mb-1.5">
              Model Name
            </label>
            <input
              id="build-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., AstraHindi-LLM, CinePulse-Video, VaniVoice-TTS"
              className="w-full px-3.5 py-2.5 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              disabled={submitting}
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-200 mb-1.5">Target Modality</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(['llm', 'image', 'audio', 'video'] as Modality[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleModalityChange(m)}
                  disabled={submitting}
                  className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    modality === m
                      ? 'bg-blue-600/25 border-sky-500 text-sky-200'
                      : 'bg-[#0B1120] border-[#1E2D4A] text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {MODALITY_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="build-goal" className="block text-sm font-medium text-slate-200 mb-1.5">
              Build Instructions & Goal
            </label>
            <textarea
              id="build-goal"
              rows={4}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="Describe what your AI model should learn, its target language/style, dataset focus, and output quality..."
              className="w-full px-3.5 py-2.5 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              disabled={submitting}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="build-policy" className="block text-sm font-medium text-slate-200 mb-1.5">
                Dual 400GB Storage Routing
              </label>
              <select
                id="build-policy"
                value={storagePolicy}
                onChange={(e) => setStoragePolicy(e.target.value as StoragePolicy)}
                disabled={submitting}
                className="w-full px-3 py-2.5 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="split_by_type">Split (Datasets → A, Weights → B)</option>
                <option value="balanced">Auto-Balance Free Space</option>
                <option value="prefer_a">Prefer Cloud Drive A (400 GB)</option>
                <option value="prefer_b">Prefer Cloud Drive B (400 GB)</option>
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-200 mb-1.5">Capabilities</span>
              <div className="flex flex-wrap gap-2">
                {FEATURE_OPTIONS[modality].map((feat) => {
                  const selected = features.includes(feat);
                  return (
                    <button
                      key={feat}
                      type="button"
                      onClick={() => toggleFeature(feat)}
                      disabled={submitting}
                      className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-sky-500/20 border-sky-500/60 text-sky-200'
                          : 'bg-[#0B1120] border-[#1E2D4A] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {feat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#1E2D4A]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white rounded-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {submitting ? 'Agents Building Blueprint...' : 'Build AI Model'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
