import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Mic,
  Play,
  Volume2,
} from 'lucide-react';
import {
  downloadBlob,
  downloadTextFile,
  drawStoryboardFrame,
  exportSvgAsPng,
  recordStoryboardToWebm,
  svgToDataUri,
  synthesizeAmbientWavBlob,
} from '../utils/browserUtils';
import type { DatasetRecord, Modality, ProjectRecord, VideoStoryboard } from '../types/foundry';

interface StudioViewProps {
  projects: ProjectRecord[];
  datasets: DatasetRecord[];
  initialModality: Modality;
  activeProjectId: string;
  onSelectProject: (id: string) => void;
}

const DEFAULT_STORYBOARD: VideoStoryboard = {
  title: 'ModelFoundry Launch Teaser',
  aspectRatio: '16:9',
  fps: 30,
  mood: 'Minimal industrial cinema',
  scenes: [
    {
      id: 'default-s1',
      title: 'Compute Hall Reveal',
      durationSec: 3,
      narration: 'Nine autonomous AI agents collaborating from a single prompt.',
      visualPrompt: 'Dark slate server hall with azure fiber centerline',
      cameraMotion: 'zoom-in',
      primaryColor: '#2563EB',
      secondaryColor: '#0B1120',
      overlayCaption: 'Autonomous AI Production Factory',
    },
    {
      id: 'default-s2',
      title: 'Dual Storage Sync',
      durationSec: 3,
      narration: 'Two federated four-hundred-gigabyte cloud drives powering datasets and weights.',
      visualPrompt: 'Twin charcoal RAID enclosures joined by glowing fiber link',
      cameraMotion: 'pan-right',
      primaryColor: '#0EA5E9',
      secondaryColor: '#0F172A',
      overlayCaption: '800 GB Federated Cloud Storage',
    },
    {
      id: 'default-s3',
      title: 'Multimodal Studio',
      durationSec: 3,
      narration: 'Build language, visual, voice, and motion models from zero.',
      visualPrompt: 'Orbital crystal prism refracting clean blue arcs',
      cameraMotion: 'orbit',
      primaryColor: '#38BDF8',
      secondaryColor: '#080D1A',
      overlayCaption: 'LLM · Image · Audio · Video',
    },
  ],
};

export function StudioView({
  projects,
  datasets,
  initialModality,
  activeProjectId,
  onSelectProject,
}: StudioViewProps) {
  const [tab, setTab] = useState<Modality>(initialModality);

  useEffect(() => {
    setTab(initialModality);
  }, [initialModality]);

  const activeProject =
    projects.find((p) => p.id === activeProjectId && p.modality === tab) ??
    projects.find((p) => p.modality === tab) ??
    projects[0];

  const activeDataset = datasets.find((d) => d.id === activeProject?.datasetId);

  // LLM Studio state
  const [llmPrompt, setLlmPrompt] = useState(
    'Explain how ModelFoundry organizes datasets and weights across two 400 GB cloud drives in simple Hinglish.'
  );
  const [llmOutput, setLlmOutput] = useState('');
  const [llmBusy, setLlmBusy] = useState(false);
  const [llmErr, setLlmErr] = useState<string | null>(null);

  // Image Vector & Prompt Studio state
  const [imgPrompt, setImgPrompt] = useState(
    'Minimalist dark glass prism refracting cool azure and silver light above calm ocean horizon'
  );
  const [imgAspect, setImgAspect] = useState<'16:9' | '1:1' | '9:16'>('16:9');
  const [imgBusy, setImgBusy] = useState(false);
  const [imgErr, setImgErr] = useState<string | null>(null);
  const [imgResult, setImgResult] = useState<{
    enhancedPrompt: string;
    negativePrompt: string;
    palette: string[];
    diffusersHint: string;
    svgMarkup: string;
    width: number;
    height: number;
  } | null>(null);

  // Audio Studio state
  const [audioMode, setAudioMode] = useState<'single' | 'dialogue' | 'synth' | 'transcribe'>('single');
  const [ttsText, setTtsText] = useState(
    'Welcome to ModelFoundry. Across two federated cloud drives, multiple AI agents build language, visual, voice, and video models.'
  );
  const [ttsVoice, setTtsVoice] = useState('Kore');
  const [ttsStyle, setTtsStyle] = useState('Clear, calm studio narrator');
  const [lineA, setLineA] = useState('Today we are building multimodal AI models directly from one workspace.');
  const [lineB, setLineB] = useState('And all datasets stay balanced across both four-hundred-gigabyte cloud drives!');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [synthMood, setSynthMood] = useState<'calm' | 'pulse' | 'bright'>('calm');
  const [synthFreq, setSynthFreq] = useState(110);
  const [synthDur, setSynthDur] = useState(5);
  const [transcript, setTranscript] = useState('');

  // Video Studio state
  const [vidPrompt, setVidPrompt] = useState(
    'A clean 3-scene launch teaser showing dark compute racks, dual 400GB storage drives syncing, and multimodal AI outputs.'
  );
  const [storyboard, setStoryboard] = useState<VideoStoryboard>(DEFAULT_STORYBOARD);
  const [vidBusy, setVidBusy] = useState(false);
  const [vidErr, setVidErr] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordPct, setRecordPct] = useState(0);
  const [webmUrl, setWebmUrl] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || tab !== 'video') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawStoryboardFrame(ctx, canvas.width, canvas.height, storyboard, 1.4);
  }, [storyboard, tab]);

  useEffect(() => {
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (webmUrl) URL.revokeObjectURL(webmUrl);
    };
  }, [audioUrl, webmUrl]);

  const runLlm = async (e: FormEvent) => {
    e.preventDefault();
    setLlmErr(null);
    setLlmBusy(true);
    try {
      const res = await fetch('/api/studio/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: llmPrompt,
          systemInstruction: activeProject?.architecture.systemInstruction ?? '',
          fewShotExamples: activeDataset?.rows.slice(0, 3) ?? [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'LLM call failed.');
      setLlmOutput(data.output || '');
    } catch (err) {
      setLlmErr(err instanceof Error ? err.message : 'Inference error.');
    } finally {
      setLlmBusy(false);
    }
  };

  const runImageSvg = async (e: FormEvent) => {
    e.preventDefault();
    setImgErr(null);
    setImgBusy(true);
    try {
      const res = await fetch('/api/studio/image-svg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: imgPrompt,
          aspect: imgAspect,
          style: 'Minimal architectural editorial vector art',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Visual generation failed.');
      setImgResult(data);
    } catch (err) {
      setImgErr(err instanceof Error ? err.message : 'Visual generation error.');
    } finally {
      setImgBusy(false);
    }
  };

  const runAudioTts = async (e: FormEvent) => {
    e.preventDefault();
    setAudioErr(null);
    setAudioBusy(true);
    try {
      const res = await fetch('/api/studio/audio-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: audioMode === 'dialogue' ? 'dialogue' : 'single',
          text: ttsText,
          voice: ttsVoice,
          style: ttsStyle,
          speakerA: 'Maya',
          speakerB: 'Kabir',
          lineA,
          lineB,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Speech synthesis failed.');
      const bin = atob(data.audioBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      const url = URL.createObjectURL(blob);
      setAudioBlob(blob);
      setAudioUrl(url);
    } catch (err) {
      setAudioErr(err instanceof Error ? err.message : 'TTS error.');
    } finally {
      setAudioBusy(false);
    }
  };

  const runLocalSynth = () => {
    const blob = synthesizeAmbientWavBlob({
      baseFreqHz: synthFreq,
      durationSec: synthDur,
      mood: synthMood,
    });
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(blob);
    setAudioUrl(URL.createObjectURL(blob));
    setAudioErr(null);
  };

  const handleAudioUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioErr(null);
    setAudioBusy(true);
    setTranscript('');
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const audioBase64 = btoa(binary);
      const res = await fetch('/api/studio/audio-transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType: file.type || 'audio/wav' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transcription failed.');
      setTranscript(data.transcript || '');
    } catch (err) {
      setAudioErr(err instanceof Error ? err.message : 'Transcription error.');
    } finally {
      setAudioBusy(false);
    }
  };

  const generateStoryboard = async (e: FormEvent) => {
    e.preventDefault();
    setVidErr(null);
    setVidBusy(true);
    try {
      const res = await fetch('/api/studio/video-storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: vidPrompt, aspectRatio: '16:9', sceneCount: 3 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Storyboard generation failed.');
      setStoryboard(data);
    } catch (err) {
      setVidErr(err instanceof Error ? err.message : 'Storyboard error.');
    } finally {
      setVidBusy(false);
    }
  };

  const playPreview = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (animRef.current) cancelAnimationFrame(animRef.current);
    const totalSec = storyboard.scenes.reduce((s, x) => s + x.durationSec, 0) || 1;
    const startMs = performance.now();
    setPlaying(true);

    const tick = () => {
      const elapsed = (performance.now() - startMs) / 1000;
      drawStoryboardFrame(ctx, canvas.width, canvas.height, storyboard, Math.min(elapsed, totalSec));
      if (elapsed >= totalSec) {
        setPlaying(false);
        return;
      }
      animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
  };

  const exportWebm = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setVidErr(null);
    setRecording(true);
    setRecordPct(0);
    try {
      const blob = await recordStoryboardToWebm(canvas, storyboard, setRecordPct);
      if (webmUrl) URL.revokeObjectURL(webmUrl);
      const url = URL.createObjectURL(blob);
      setWebmUrl(url);
      downloadBlob(`${storyboard.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'foundry-clip'}.webm`, blob);
    } catch (err) {
      setVidErr(err instanceof Error ? err.message : 'WebM export failed.');
    } finally {
      setRecording(false);
    }
  };

  const TABS: Array<{ id: Modality; label: string; icon: typeof MessageSquare }> = [
    { id: 'llm', label: 'LLM Studio', icon: MessageSquare },
    { id: 'image', label: 'Image Studio', icon: ImageIcon },
    { id: 'audio', label: 'Audio & Voice', icon: Mic },
    { id: 'video', label: 'Video Studio', icon: Film },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-semibold text-white">Multimodal AI Studio</h1>
          <p className="text-sm text-slate-400 mt-1">
            Run and export real outputs across language, vector visual, 24kHz WAV audio, and WebM motion video.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0D1526] border border-[#1E2D4A] rounded-lg w-fit shrink-0 max-w-full overflow-x-auto">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-[#1A2A48] text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* LLM Studio */}
      {tab === 'llm' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={runLlm}
            className="lg:col-span-5 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4"
          >
            <div>
              <label htmlFor="studio-llm-model" className="block text-xs text-slate-400 mb-1.5">
                Active Model Config
              </label>
              <select
                id="studio-llm-model"
                value={activeProject?.id ?? ''}
                onChange={(e) => onSelectProject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.modality.toUpperCase()})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1.5">
                System persona + {activeDataset?.rows.slice(0, 3).length ?? 0} dataset few-shot examples attached.
              </p>
            </div>

            <div>
              <label htmlFor="llm-prompt" className="block text-xs text-slate-400 mb-1.5">
                Prompt
              </label>
              <textarea
                id="llm-prompt"
                rows={5}
                value={llmPrompt}
                onChange={(e) => setLlmPrompt(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {llmErr && (
              <div className="rounded-md bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-200">
                {llmErr}
              </div>
            )}

            <button
              type="submit"
              disabled={llmBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md"
            >
              {llmBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              {llmBusy ? 'Running Inference...' : 'Generate Response'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#1E2D4A]">
              <h2 className="font-display text-sm font-semibold text-white">Model Output</h2>
              <span className="text-xs text-slate-400 font-mono">Live · gemini-helium</span>
            </div>
            <div className="flex-1 pt-4 min-h-[260px] text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
              {llmOutput || (
                <p className="text-slate-500">
                  Run a prompt to inspect how {activeProject?.name ?? 'your model'} responds using its curated dataset examples.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Image Studio */}
      {tab === 'image' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={runImageSvg}
            className="lg:col-span-5 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4"
          >
            <p className="text-xs text-slate-400 leading-relaxed">
              Generates crisp layered vector SVG artwork & downloadable PNGs live, plus a tuned SDXL/Flux Diffusers prompt package for your GPU training scripts.
            </p>
            <div>
              <label htmlFor="img-prompt" className="block text-xs text-slate-400 mb-1.5">
                Visual Concept
              </label>
              <textarea
                id="img-prompt"
                rows={4}
                value={imgPrompt}
                onChange={(e) => setImgPrompt(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <span className="block text-xs text-slate-400 mb-1.5">Aspect Ratio</span>
              <div className="flex gap-2">
                {(['16:9', '1:1', '9:16'] as const).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setImgAspect(ar)}
                    className={`px-3 py-1.5 text-xs font-mono rounded-md border ${
                      imgAspect === ar
                        ? 'bg-blue-600/25 border-sky-500 text-sky-200'
                        : 'bg-[#0B1120] border-[#1E2D4A] text-slate-400'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>

            {imgErr && (
              <div className="rounded-md bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-200">
                {imgErr}
              </div>
            )}

            <button
              type="submit"
              disabled={imgBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md"
            >
              {imgBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              {imgBusy ? 'Generating Artwork...' : 'Generate Visual & Prompt Spec'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4">
            {imgResult ? (
              <>
                <div className="rounded-md overflow-hidden border border-[#1E2D4A] bg-[#080D1A] flex items-center justify-center max-h-[380px]">
                  <img
                    src={svgToDataUri(imgResult.svgMarkup)}
                    alt={`Generated vector artwork for ${imgPrompt}`}
                    className="w-full h-full object-contain max-h-[380px]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {imgResult.palette.slice(0, 5).map((hex) => (
                      <span
                        key={hex}
                        title={hex}
                        className="h-5 w-5 rounded border border-white/15 inline-block"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile('foundry-visual.svg', imgResult.svgMarkup, 'image/svg+xml')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#0B1120] border border-[#243656] rounded-md"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download SVG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportSvgAsPng(
                          imgResult.svgMarkup,
                          imgResult.width,
                          imgResult.height,
                          'foundry-visual.png'
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download PNG
                    </button>
                  </div>
                </div>
                <div className="pt-3 border-t border-[#1E2D4A] space-y-2 text-xs">
                  <p className="text-slate-400 font-medium">Enhanced Diffusion Prompt</p>
                  <p className="text-slate-200 leading-relaxed">{imgResult.enhancedPrompt}</p>
                  <p className="text-slate-500">{imgResult.diffusersHint}</p>
                </div>
              </>
            ) : (
              <div className="min-h-[300px] flex flex-col items-center justify-center text-center p-6">
                <img
                  src="/src/assets/images/modality_image_preview_1798284409806.jpg"
                  alt="Sample studio glass refraction preview"
                  referrerPolicy="no-referrer"
                  className="h-44 w-72 object-cover rounded-md border border-[#1E2D4A] mb-4"
                />
                <p className="text-sm text-slate-300">
                  Enter a concept to generate vector SVG/PNG artwork and a Diffusers training prompt.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Audio Studio */}
      {tab === 'audio' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'single', label: 'Single Voice TTS' },
                { id: 'dialogue', label: 'Dual-Speaker Podcast' },
                { id: 'synth', label: 'Ambient WAV Synth' },
                { id: 'transcribe', label: 'Audio Transcription' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setAudioMode(m.id);
                  setAudioErr(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                  audioMode === m.id
                    ? 'bg-blue-600/25 border-sky-500 text-sky-200'
                    : 'bg-[#111A2E] border-[#1E2D4A] text-slate-400 hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4">
              {audioMode === 'single' && (
                <form onSubmit={runAudioTts} className="space-y-4">
                  <div>
                    <label htmlFor="tts-script" className="block text-xs text-slate-400 mb-1">
                      Narration Script (24kHz WAV via Gemini TTS)
                    </label>
                    <textarea
                      id="tts-script"
                      rows={4}
                      value={ttsText}
                      onChange={(e) => setTtsText(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="tts-voice" className="block text-xs text-slate-400 mb-1">
                        Voice
                      </label>
                      <select
                        id="tts-voice"
                        value={ttsVoice}
                        onChange={(e) => setTtsVoice(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                      >
                        {['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'].map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="tts-style" className="block text-xs text-slate-400 mb-1">
                        Delivery Style
                      </label>
                      <input
                        id="tts-style"
                        type="text"
                        value={ttsStyle}
                        onChange={(e) => setTtsStyle(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={audioBusy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md"
                  >
                    {audioBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    {audioBusy ? 'Synthesizing WAV...' : 'Generate Speech Audio'}
                  </button>
                </form>
              )}

              {audioMode === 'dialogue' && (
                <form onSubmit={runAudioTts} className="space-y-4">
                  <div>
                    <label htmlFor="dlg-a" className="block text-xs text-slate-400 mb-1">
                      Speaker 1 (Maya · Kore)
                    </label>
                    <input
                      id="dlg-a"
                      type="text"
                      value={lineA}
                      onChange={(e) => setLineA(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="dlg-b" className="block text-xs text-slate-400 mb-1">
                      Speaker 2 (Kabir · Puck)
                    </label>
                    <input
                      id="dlg-b"
                      type="text"
                      value={lineB}
                      onChange={(e) => setLineB(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={audioBusy}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md"
                  >
                    {audioBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    {audioBusy ? 'Rendering Dialogue...' : 'Generate Podcast Audio'}
                  </button>
                </form>
              )}

              {audioMode === 'synth' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-400">
                    Generates real procedural 24kHz WAV ambient chord pads directly inside your browser (offline-capable).
                  </p>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="synth-mood" className="block text-xs text-slate-400 mb-1">
                        Mood
                      </label>
                      <select
                        id="synth-mood"
                        value={synthMood}
                        onChange={(e) => setSynthMood(e.target.value as 'calm' | 'pulse' | 'bright')}
                        className="w-full px-2.5 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                      >
                        <option value="calm">Calm</option>
                        <option value="pulse">Pulse</option>
                        <option value="bright">Bright</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="synth-freq" className="block text-xs text-slate-400 mb-1">
                        Root Hz
                      </label>
                      <input
                        id="synth-freq"
                        type="number"
                        min={55}
                        max={440}
                        value={synthFreq}
                        onChange={(e) => setSynthFreq(Number(e.target.value))}
                        className="w-full px-2.5 py-2 text-sm font-mono rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                      />
                    </div>
                    <div>
                      <label htmlFor="synth-dur" className="block text-xs text-slate-400 mb-1">
                        Seconds
                      </label>
                      <input
                        id="synth-dur"
                        type="number"
                        min={2}
                        max={12}
                        value={synthDur}
                        onChange={(e) => setSynthDur(Number(e.target.value))}
                        className="w-full px-2.5 py-2 text-sm font-mono rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={runLocalSynth}
                    className="w-full px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md"
                  >
                    Synthesize Ambient WAV
                  </button>
                </div>
              )}

              {audioMode === 'transcribe' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-400">
                    Upload a WAV, MP3, or WebM audio clip to transcribe it via Gemini 3.5 Transcribe.
                  </p>
                  <label className="block w-full rounded-md border border-dashed border-[#2A3F66] bg-[#0B1120] p-6 text-center cursor-pointer hover:border-sky-400 transition-colors">
                    <span className="text-sm text-slate-200 font-medium">
                      {audioBusy ? 'Transcribing audio...' : 'Choose Audio File (.wav, .mp3, .webm)'}
                    </span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioUpload}
                      disabled={audioBusy}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}

              {audioErr && (
                <div className="rounded-md bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-200">
                  {audioErr}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center gap-2 pb-3 border-b border-[#1E2D4A]">
                <Volume2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold text-white">Audio Output Deck</h2>
              </div>

              {audioMode === 'transcribe' ? (
                <div className="flex-1 min-h-[180px] text-sm text-slate-200 whitespace-pre-wrap">
                  {transcript || (
                    <p className="text-slate-500">Uploaded audio transcripts appear here.</p>
                  )}
                </div>
              ) : audioUrl ? (
                <div className="space-y-4">
                  <audio controls src={audioUrl} className="w-full" />
                  <button
                    type="button"
                    onClick={() => audioBlob && downloadBlob('foundry-audio.wav', audioBlob)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download 24kHz WAV
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-6 text-center">
                  <img
                    src="/src/assets/images/modality_audio_preview_1798284407866.jpg"
                    alt="Studio condenser microphone preview"
                    referrerPolicy="no-referrer"
                    className="h-36 w-64 object-cover rounded-md border border-[#1E2D4A] mb-3"
                  />
                  <p className="text-xs text-slate-400">
                    Synthesize speech, dual-speaker dialogue, or an ambient WAV pad to listen & download.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Video Studio */}
      {tab === 'video' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={generateStoryboard}
            className="lg:col-span-5 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4"
          >
            <p className="text-xs text-slate-400 leading-relaxed">
              The Video Director Agent creates a timed multi-scene storyboard. Our built-in motion renderer plays it at 30fps and exports a downloadable WebM video file right in your browser.
            </p>
            <div>
              <label htmlFor="vid-prompt" className="block text-xs text-slate-400 mb-1.5">
                Video Concept Prompt
              </label>
              <textarea
                id="vid-prompt"
                rows={4}
                value={vidPrompt}
                onChange={(e) => setVidPrompt(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md bg-[#0B1120] border border-[#1E2D4A] text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            {vidErr && (
              <div className="rounded-md bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-200">
                {vidErr}
              </div>
            )}

            <button
              type="submit"
              disabled={vidBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md"
            >
              {vidBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              {vidBusy ? 'Directing Scenes...' : 'Generate AI Storyboard'}
            </button>

            <div className="pt-3 border-t border-[#1E2D4A] space-y-2.5 max-h-60 overflow-y-auto">
              <p className="text-xs font-medium text-slate-200">
                {storyboard.title} · {storyboard.scenes.length} scenes
              </p>
              {storyboard.scenes.map((s, idx) => (
                <div key={s.id} className="text-xs pb-2 border-b border-[#1E2D4A]/60 last:border-b-0">
                  <p className="text-sky-300 font-medium">
                    Scene {idx + 1}: {s.title} ({s.durationSec}s · {s.cameraMotion})
                  </p>
                  <p className="text-slate-400 mt-0.5">{s.narration}</p>
                </div>
              ))}
            </div>
          </form>

          <div className="lg:col-span-7 rounded-lg border border-[#1E2D4A] bg-[#111A2E] p-5 space-y-4">
            <canvas
              ref={canvasRef}
              width={800}
              height={450}
              data-testid="video-preview-canvas"
              className="w-full aspect-video rounded-md border border-[#1E2D4A] bg-[#050811]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={playPreview}
                  disabled={recording}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-100 bg-[#0B1120] hover:bg-[#16223B] border border-[#243656] rounded-md"
                >
                  <Play className="h-3.5 w-3.5" />
                  {playing ? 'Playing...' : 'Preview Animation'}
                </button>
                <button
                  type="button"
                  onClick={exportWebm}
                  disabled={recording}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md"
                >
                  {recording ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  {recording ? `Rendering ${recordPct}%` : 'Render & Download WebM'}
                </button>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                800 × 450 · 30 fps · WebM
              </span>
            </div>

            {webmUrl && (
              <div className="pt-3 border-t border-[#1E2D4A]">
                <p className="text-xs text-slate-400 mb-2">Rendered Video File</p>
                <video controls src={webmUrl} className="w-full rounded-md border border-[#1E2D4A]" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
