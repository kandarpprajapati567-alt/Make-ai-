import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared v1beta-compatible default client for text, JSON, reasoning
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

// Dedicated v1beta client for TTS & audio transcription
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

function hasApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function sendGeminiError(res: Response, err: unknown, fallbackMessage: string) {
  const message = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/i.test(message)) {
    res.status(403).json({
      error: 'Gemini API key is missing or invalid. Please check Settings > Secrets.',
    });
    return;
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(message)) {
    res.status(429).json({
      error: 'API quota reached temporarily. Please wait a moment and try again.',
    });
    return;
  }
  console.error('[ModelFoundry API error]', message);
  res.status(500).json({ error: `${fallbackMessage}: ${message}` });
}

function parseJsonSafely<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

function sanitizeSvg(svgRaw: string): string {
  const match = svgRaw.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return '';
  let svg = match[0];
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/href\s*=\s*["'](?!#)[^"']*["']/gi, '');
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

function clampString(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

const app = express();
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, geminiConfigured: hasApiKey() });
});

app.post('/api/agents/orchestrate', async (req: Request, res: Response) => {
  const name = clampString(req.body?.name, 80);
  const goal = clampString(req.body?.goal, 1200);
  const modalityRaw = clampString(req.body?.modality, 20).toLowerCase();
  const modality = (['llm', 'image', 'audio', 'video'].includes(modalityRaw)
    ? modalityRaw
    : 'llm') as 'llm' | 'image' | 'audio' | 'video';
  const features = Array.isArray(req.body?.features)
    ? req.body.features.map((f: unknown) => clampString(f, 40)).filter(Boolean).slice(0, 8)
    : [];

  if (!name || !goal) {
    res.status(400).json({ error: 'Project name and build goal are required.' });
    return;
  }

  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are the Chief Orchestrator inside ModelFoundry, coordinating Research, Architect, Data, Developer, Compute, QA, Security, and Deploy agents to design custom AI models from scratch across LLM, Image, Audio, and Video modalities. Return strictly valid JSON matching the requested schema. Keep descriptions crisp, practical, and realistic for free/local GPU training (Colab T4 16GB or Kaggle 2xT4 30GB) and dual 400GB+400GB Google Drive federated storage.',
      input: JSON.stringify({
        task: 'Design a complete zero-to-production AI model build blueprint, agent execution log summaries, and 5 initial dataset training rows.',
        projectName: name,
        modality,
        goal,
        requestedFeatures: features,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            architecture: {
              type: 'object',
              properties: {
                backbone: { type: 'string' },
                parameterCountBillions: { type: 'number' },
                contextOrResolution: { type: 'string' },
                precision: { type: 'string' },
                format: { type: 'string' },
                trainingMethod: { type: 'string' },
                layers: { type: 'integer' },
                hiddenSize: { type: 'integer' },
                systemInstruction: { type: 'string' },
                learningRate: { type: 'string' },
                batchSize: { type: 'integer' },
                epochs: { type: 'integer' },
                optimizer: { type: 'string' },
                scheduler: { type: 'string' },
              },
              required: [
                'backbone',
                'parameterCountBillions',
                'contextOrResolution',
                'precision',
                'format',
                'trainingMethod',
                'layers',
                'hiddenSize',
                'systemInstruction',
                'learningRate',
                'batchSize',
                'epochs',
                'optimizer',
                'scheduler',
              ],
            },
            agentSteps: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  agentId: { type: 'string' },
                  agentName: { type: 'string' },
                  stage: { type: 'string' },
                  summary: { type: 'string' },
                },
                required: ['agentId', 'agentName', 'stage', 'summary'],
              },
            },
            datasetRows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  instruction: { type: 'string' },
                  input: { type: 'string' },
                  output: { type: 'string' },
                  modalityTag: { type: 'string' },
                },
                required: ['instruction', 'output', 'modalityTag'],
              },
            },
          },
          required: ['architecture', 'agentSteps', 'datasetRows'],
        },
      },
      store: false,
    });

    const parsed = parseJsonSafely<{
      architecture?: Record<string, unknown>;
      agentSteps?: Array<{ agentId: string; agentName: string; stage: string; summary: string }>;
      datasetRows?: Array<{ instruction: string; input?: string; output: string; modalityTag: string }>;
    } | null>(interaction.output_text, null);

    if (!parsed || !parsed.architecture) {
      res.status(502).json({ error: 'Orchestrator returned an unreadable blueprint. Please retry.' });
      return;
    }

    res.json(parsed);
  } catch (err) {
    sendGeminiError(res, err, 'Multi-agent orchestration failed');
  }
});

app.post('/api/datasets/generate', async (req: Request, res: Response) => {
  const goal = clampString(req.body?.goal, 1000);
  const modality = clampString(req.body?.modality, 20) || 'llm';
  const count = Math.min(12, Math.max(2, Number(req.body?.count) || 5));
  const existingInstructions = Array.isArray(req.body?.existingInstructions)
    ? req.body.existingInstructions.slice(0, 12).map((x: unknown) => clampString(x, 140))
    : [];

  if (!goal) {
    res.status(400).json({ error: 'Please provide a dataset goal or topic.' });
    return;
  }
  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are the Data Agent inside ModelFoundry. Generate diverse, clean, high-signal synthetic training records tailored to the specified AI modality (llm, image, audio, or video). Avoid repeating existing instructions. Return strictly valid JSON.',
      input: JSON.stringify({
        modality,
        datasetGoal: goal,
        requestedCount: count,
        avoidDuplicatesOf: existingInstructions,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            rows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  instruction: { type: 'string' },
                  input: { type: 'string' },
                  output: { type: 'string' },
                  modalityTag: { type: 'string' },
                },
                required: ['instruction', 'output', 'modalityTag'],
              },
            },
          },
          required: ['rows'],
        },
      },
      store: false,
    });

    const parsed = parseJsonSafely<{
      rows?: Array<{ instruction: string; input?: string; output: string; modalityTag: string }>;
    }>(interaction.output_text, { rows: [] });

    res.json({ rows: parsed.rows ?? [] });
  } catch (err) {
    sendGeminiError(res, err, 'Dataset synthesis failed');
  }
});

app.post('/api/studio/llm', async (req: Request, res: Response) => {
  const prompt = clampString(req.body?.prompt, 4000);
  const systemInstruction = clampString(req.body?.systemInstruction, 2000);
  const fewShotExamples = Array.isArray(req.body?.fewShotExamples)
    ? req.body.fewShotExamples.slice(0, 4)
    : [];

  if (!prompt) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  try {
    const contextPrefix =
      fewShotExamples.length > 0
        ? `\n\nReference style examples from this model's curated dataset:\n${fewShotExamples
            .map(
              (ex: { instruction?: string; output?: string }, idx: number) =>
                `Example ${idx + 1}\nUser: ${clampString(ex.instruction, 240)}\nTarget: ${clampString(ex.output, 320)}`
            )
            .join('\n\n')}`
        : '';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `${systemInstruction || 'You are a helpful AI model built in ModelFoundry.'}${contextPrefix}`,
      input: prompt,
      store: false,
    });

    res.json({ output: interaction.output_text ?? '' });
  } catch (err) {
    sendGeminiError(res, err, 'LLM inference failed');
  }
});

app.post('/api/studio/image-svg', async (req: Request, res: Response) => {
  const prompt = clampString(req.body?.prompt, 1200);
  const style = clampString(req.body?.style, 80) || 'Architectural editorial vector';
  const aspect = clampString(req.body?.aspect, 20) || '16:9';

  if (!prompt) {
    res.status(400).json({ error: 'Visual prompt is required.' });
    return;
  }
  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  const dimensions =
    aspect === '1:1'
      ? { w: 600, h: 600 }
      : aspect === '9:16'
        ? { w: 450, h: 800 }
        : { w: 800, h: 450 };

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a visual design & diffusion prompt engineer. Return strictly valid JSON containing: (1) an enhanced image generation prompt ready for SDXL/Flux/Diffusers, (2) a negativePrompt, (3) lighting/camera specs, and (4) a rich, artistic, multi-layered self-contained SVG illustration (`svgMarkup`) using gradients, clean geometric silhouettes, atmospheric lighting circles, and balanced composition matching the exact viewBox. Do NOT include scripts, external images, or event handlers inside the SVG.',
      input: JSON.stringify({
        concept: prompt,
        style,
        viewBox: `0 0 ${dimensions.w} ${dimensions.h}`,
        width: dimensions.w,
        height: dimensions.h,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            enhancedPrompt: { type: 'string' },
            negativePrompt: { type: 'string' },
            palette: { type: 'array', items: { type: 'string' } },
            svgMarkup: { type: 'string' },
            diffusersHint: { type: 'string' },
          },
          required: ['enhancedPrompt', 'negativePrompt', 'palette', 'svgMarkup', 'diffusersHint'],
        },
      },
      store: false,
    });

    const parsed = parseJsonSafely<{
      enhancedPrompt: string;
      negativePrompt: string;
      palette: string[];
      svgMarkup: string;
      diffusersHint: string;
    } | null>(interaction.output_text, null);

    if (!parsed) {
      res.status(502).json({ error: 'Visual synthesis returned invalid output. Please retry.' });
      return;
    }

    const safeSvg = sanitizeSvg(parsed.svgMarkup);
    if (!safeSvg) {
      res.status(502).json({ error: 'Model did not emit valid SVG markup. Please try again.' });
      return;
    }

    res.json({
      enhancedPrompt: parsed.enhancedPrompt,
      negativePrompt: parsed.negativePrompt,
      palette: parsed.palette,
      diffusersHint: parsed.diffusersHint,
      svgMarkup: safeSvg,
      width: dimensions.w,
      height: dimensions.h,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Visual prompt & SVG synthesis failed');
  }
});

app.post('/api/studio/audio-tts', async (req: Request, res: Response) => {
  const mode = req.body?.mode === 'dialogue' ? 'dialogue' : 'single';
  const text = clampString(req.body?.text, 2000);
  const voice = clampString(req.body?.voice, 30) || 'Kore';
  const style = clampString(req.body?.style, 160) || 'Clear, warm studio narrator';
  const speakerA = clampString(req.body?.speakerA, 30) || 'Maya';
  const speakerB = clampString(req.body?.speakerB, 30) || 'Kabir';
  const lineA = clampString(req.body?.lineA, 600);
  const lineB = clampString(req.body?.lineB, 600);

  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  try {
    if (mode === 'dialogue') {
      if (!lineA || !lineB) {
        res.status(400).json({ error: 'Both speaker lines are required for dialogue mode.' });
        return;
      }
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: [
          {
            type: 'text',
            text: `${speakerA}: ${lineA}`,
            annotations: [
              { type: 'speech_metadata', speaker: speakerA, style: 'Warm, articulate studio host' },
            ],
          },
          {
            type: 'text',
            text: `${speakerB}: ${lineB}`,
            annotations: [
              { type: 'speech_metadata', speaker: speakerB, style: 'Curious, insightful co-host' },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: speakerA, voice: 'Kore' },
              { speaker: speakerB, voice: 'Puck' },
            ],
          },
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No dialogue audio returned from TTS model.' });
        return;
      }
      res.json({ audioBase64: audio.data, mimeType: audio.mime_type || 'audio/wav' });
      return;
    }

    if (!text) {
      res.status(400).json({ error: 'Script text is required for speech synthesis.' });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text,
          annotations: [{ type: 'speech_metadata', style }],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [{ language: 'en-US', voice }],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'No speech audio returned from TTS model.' });
      return;
    }
    res.json({ audioBase64: audio.data, mimeType: audio.mime_type || 'audio/wav' });
  } catch (err) {
    sendGeminiError(res, err, 'Speech synthesis failed');
  }
});

app.post('/api/studio/audio-transcribe', async (req: Request, res: Response) => {
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
  const mimeType = clampString(req.body?.mimeType, 50) || 'audio/wav';

  if (!audioBase64) {
    res.status(400).json({ error: 'Audio data is required.' });
    return;
  }
  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe this audio clearly and accurately.',
        },
      ],
      store: false,
    });

    res.json({ transcript: interaction.output_text ?? '' });
  } catch (err) {
    sendGeminiError(res, err, 'Audio transcription failed');
  }
});

app.post('/api/studio/video-storyboard', async (req: Request, res: Response) => {
  const prompt = clampString(req.body?.prompt, 1200);
  const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
  const sceneCount = Math.min(5, Math.max(2, Number(req.body?.sceneCount) || 3));

  if (!prompt) {
    res.status(400).json({ error: 'Video concept prompt is required.' });
    return;
  }
  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a Video Director Agent inside ModelFoundry. Convert the user prompt into a crisp multi-scene cinematic storyboard JSON ready for our live Canvas-to-WebM motion renderer and CogVideoX pipeline. Use harmonious hex colors (primaryColor and secondaryColor) suitable for dark slate editorial cinema. cameraMotion must be one of: zoom-in, pan-left, pan-right, orbit, static.',
      input: JSON.stringify({
        concept: prompt,
        aspectRatio,
        sceneCount,
        targetFps: 30,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            mood: { type: 'string' },
            scenes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  durationSec: { type: 'number' },
                  narration: { type: 'string' },
                  visualPrompt: { type: 'string' },
                  cameraMotion: { type: 'string' },
                  primaryColor: { type: 'string' },
                  secondaryColor: { type: 'string' },
                  overlayCaption: { type: 'string' },
                },
                required: [
                  'title',
                  'durationSec',
                  'narration',
                  'visualPrompt',
                  'cameraMotion',
                  'primaryColor',
                  'secondaryColor',
                  'overlayCaption',
                ],
              },
            },
          },
          required: ['title', 'mood', 'scenes'],
        },
      },
      store: false,
    });

    const parsed = parseJsonSafely<{
      title: string;
      mood: string;
      scenes: Array<{
        title: string;
        durationSec: number;
        narration: string;
        visualPrompt: string;
        cameraMotion: string;
        primaryColor: string;
        secondaryColor: string;
        overlayCaption: string;
      }>;
    } | null>(interaction.output_text, null);

    if (!parsed || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      res.status(502).json({ error: 'Storyboard generation failed. Please retry.' });
      return;
    }

    const allowedMotions = new Set(['zoom-in', 'pan-left', 'pan-right', 'orbit', 'static']);
    res.json({
      title: parsed.title,
      aspectRatio,
      fps: 30,
      mood: parsed.mood,
      scenes: parsed.scenes.map((s, idx) => ({
        id: `scene-${Date.now()}-${idx}`,
        title: s.title,
        durationSec: Math.min(8, Math.max(2, Number(s.durationSec) || 3)),
        narration: s.narration,
        visualPrompt: s.visualPrompt,
        cameraMotion: allowedMotions.has(s.cameraMotion) ? s.cameraMotion : 'zoom-in',
        primaryColor: /^#[0-9a-f]{6}$/i.test(s.primaryColor) ? s.primaryColor : '#1D4ED8',
        secondaryColor: /^#[0-9a-f]{6}$/i.test(s.secondaryColor) ? s.secondaryColor : '#0F172A',
        overlayCaption: s.overlayCaption,
      })),
    });
  } catch (err) {
    sendGeminiError(res, err, 'Video storyboard generation failed');
  }
});

app.post('/api/evolution/evaluate', async (req: Request, res: Response) => {
  const modelName = clampString(req.body?.modelName, 80);
  const modality = clampString(req.body?.modality, 20) || 'llm';
  const systemInstruction = clampString(req.body?.systemInstruction, 2000);
  const testPrompt = clampString(req.body?.testPrompt, 1500);

  if (!testPrompt) {
    res.status(400).json({ error: 'Test prompt is required.' });
    return;
  }
  if (!hasApiKey()) {
    res.status(503).json({ error: 'Gemini API key is not configured in Settings > Secrets.' });
    return;
  }

  try {
    const responseTurn = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        systemInstruction || `You are ${modelName}, a ${modality} AI model built in ModelFoundry.`,
      input: testPrompt,
      store: false,
    });
    const modelResponse = responseTurn.output_text ?? '';

    const judgeTurn = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are the QA Judge Agent inside ModelFoundry. Objectively grade the model response against the user prompt on Accuracy, Clarity, and Instruction Adherence (0-100 integers). Provide 2 concise improvement recommendations. Return strictly valid JSON.',
      input: JSON.stringify({
        modelName,
        modality,
        testPrompt,
        modelResponse,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overallScore: { type: 'integer' },
            passed: { type: 'boolean' },
            metrics: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  criterion: { type: 'string' },
                  score: { type: 'integer' },
                  note: { type: 'string' },
                },
                required: ['criterion', 'score', 'note'],
              },
            },
            recommendations: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['overallScore', 'passed', 'metrics', 'recommendations'],
        },
      },
      store: false,
    });

    const graded = parseJsonSafely<{
      overallScore: number;
      passed: boolean;
      metrics: Array<{ criterion: string; score: number; note: string }>;
      recommendations: string[];
    } | null>(judgeTurn.output_text, null);

    if (!graded) {
      res.status(502).json({ error: 'QA Judge returned invalid evaluation output.' });
      return;
    }

    res.json({
      modelResponse,
      ...graded,
    });
  } catch (err) {
    sendGeminiError(res, err, 'Model evaluation failed');
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[ModelFoundry] Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[ModelFoundry] Failed to start server:', err);
  process.exit(1);
});
