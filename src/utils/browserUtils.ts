import type { VideoStoryboard } from '../types/foundry';

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function svgToDataUri(svgMarkup: string): string {
  const encoded = encodeURIComponent(svgMarkup)
    .replace(/'/g, '%27')
    .replace(/"/g, '%22');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
}

export function exportSvgAsPng(
  svgMarkup: string,
  width: number,
  height: number,
  filename: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('PNG export failed'));
          return;
        }
        downloadBlob(filename, blob);
        resolve();
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Could not decode SVG graphic'));
    img.src = svgToDataUri(svgMarkup);
  });
}

// Procedural WAV synthesizer for ambient/SFX loops using zero external APIs
export function synthesizeAmbientWavBlob(params: {
  baseFreqHz: number;
  durationSec: number;
  mood: 'calm' | 'pulse' | 'bright';
}): Blob {
  const sampleRate = 24000;
  const duration = Math.min(12, Math.max(2, params.durationSec));
  const numSamples = Math.floor(sampleRate * duration);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const chordRatios =
    params.mood === 'bright'
      ? [1, 1.25, 1.5, 2]
      : params.mood === 'pulse'
        ? [1, 1.189, 1.498, 2]
        : [1, 1.2, 1.5, 1.78];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const fadeIn = Math.min(1, t / 0.4);
    const fadeOut = Math.min(1, (duration - t) / 0.8);
    const envelope = fadeIn * fadeOut;

    const lfo =
      params.mood === 'pulse'
        ? 0.55 + 0.45 * Math.sin(2 * Math.PI * 1.5 * t)
        : 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.28 * t);

    let sample = 0;
    chordRatios.forEach((ratio, idx) => {
      const freq = params.baseFreqHz * ratio;
      sample += Math.sin(2 * Math.PI * freq * t + idx * 0.7) * (idx === 0 ? 0.4 : 0.2);
    });
    sample = sample * 0.42 * envelope * lfo;
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.floor(clamped * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function drawStoryboardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  storyboard: VideoStoryboard,
  elapsedSec: number
): void {
  const totalSec = storyboard.scenes.reduce((acc, s) => acc + s.durationSec, 0) || 1;
  const wrapped = Math.min(elapsedSec, totalSec - 0.001);

  let accum = 0;
  let sceneIndex = 0;
  let localSec = 0;
  for (let i = 0; i < storyboard.scenes.length; i++) {
    const s = storyboard.scenes[i];
    if (wrapped < accum + s.durationSec || i === storyboard.scenes.length - 1) {
      sceneIndex = i;
      localSec = Math.max(0, wrapped - accum);
      break;
    }
    accum += s.durationSec;
  }

  const scene = storyboard.scenes[sceneIndex];
  const progress = Math.min(1, localSec / Math.max(0.5, scene.durationSec));

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, scene.secondaryColor || '#090F1E');
  grad.addColorStop(1, '#050811');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Camera motion transforms for procedural cinema geometry
  const offsetX =
    scene.cameraMotion === 'pan-left'
      ? (0.5 - progress) * width * 0.16
      : scene.cameraMotion === 'pan-right'
        ? (progress - 0.5) * width * 0.16
        : scene.cameraMotion === 'orbit'
          ? Math.sin(progress * Math.PI * 2) * width * 0.08
          : 0;
  const offsetY =
    scene.cameraMotion === 'orbit' ? Math.cos(progress * Math.PI * 2) * height * 0.05 : 0;
  const zoom =
    scene.cameraMotion === 'zoom-in' ? 0.92 + progress * 0.28 : 1.0 + progress * 0.06;

  ctx.save();
  ctx.translate(width / 2 + offsetX, height / 2 + offsetY);
  ctx.scale(zoom, zoom);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
  ctx.lineWidth = 1;
  const step = 48;
  for (let x = -width; x <= width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, -height);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = -height; y <= height; y += step) {
    ctx.beginPath();
    ctx.moveTo(-width, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Luminous atmospheric core orb
  const orb = ctx.createRadialGradient(0, 0, 12, 0, 0, Math.min(width, height) * 0.42);
  orb.addColorStop(0, `${scene.primaryColor}AA`);
  orb.addColorStop(0.45, `${scene.primaryColor}2E`);
  orb.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(width, height) * 0.42, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting procedural geometric arcs
  for (let k = 0; k < 4; k++) {
    const r = (Math.min(width, height) * (0.14 + k * 0.065));
    const startAngle = elapsedSec * (0.55 - k * 0.11) + k * 1.4;
    ctx.strokeStyle = k % 2 === 0 ? `${scene.primaryColor}88` : 'rgba(226,232,240,0.22)';
    ctx.lineWidth = k === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, startAngle, startAngle + Math.PI * 0.72);
    ctx.stroke();
  }

  // Subtle floating particles
  for (let p = 0; p < 18; p++) {
    const angle = p * 0.95 + elapsedSec * 0.25;
    const dist = 60 + ((p * 29) % Math.floor(Math.min(width, height) * 0.45));
    const px = Math.cos(angle) * dist;
    const py = Math.sin(angle * 1.2) * dist * 0.65;
    ctx.fillStyle = p % 3 === 0 ? '#E2E8F0' : `${scene.primaryColor}CC`;
    ctx.beginPath();
    ctx.arc(px, py, (p % 3) + 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Measured bottom scrim for crisp typography contrast
  const scrim = ctx.createLinearGradient(0, height * 0.56, 0, height);
  scrim.addColorStop(0, 'rgba(5,8,17,0)');
  scrim.addColorStop(1, 'rgba(5,8,17,0.88)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, height * 0.56, width, height * 0.44);

  // Scene fade envelope
  const fadeAlpha = Math.min(1, localSec / 0.35, (scene.durationSec - localSec) / 0.3);
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, fadeAlpha);

  const pad = Math.round(width * 0.06);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.font = `500 ${Math.max(12, Math.round(width * 0.017))}px "JetBrains Mono", monospace`;
  ctx.fillText(`SCENE ${sceneIndex + 1} / ${storyboard.scenes.length} · ${scene.cameraMotion.toUpperCase()}`, pad, height - pad - 54);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${Math.max(20, Math.round(width * 0.036))}px "Outfit", sans-serif`;
  ctx.fillText(scene.overlayCaption || scene.title, pad, height - pad - 20);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `400 ${Math.max(13, Math.round(width * 0.019))}px "DM Sans", sans-serif`;
  const maxNarration = scene.narration.length > 96 ? `${scene.narration.slice(0, 93)}...` : scene.narration;
  ctx.fillText(maxNarration, pad, height - pad + 8);
  ctx.restore();

  // Subtle top progress rule
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, 0, width, 4);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, 0, width * (wrapped / totalSec), 4);
}

export async function recordStoryboardToWebm(
  canvas: HTMLCanvasElement,
  storyboard: VideoStoryboard,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('WebM recording is not supported in this browser.');
  }
  const totalSec = storyboard.scenes.reduce((acc, s) => acc + s.durationSec, 0);
  const fps = 30;
  const stream = canvas.captureStream(fps);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('MediaRecorder failed'));
  });

  recorder.start();
  const startMs = performance.now();

  await new Promise<void>((resolve) => {
    function step() {
      const elapsed = (performance.now() - startMs) / 1000;
      drawStoryboardFrame(ctx!, canvas.width, canvas.height, storyboard, Math.min(elapsed, totalSec));
      onProgress?.(Math.min(100, Math.round((elapsed / totalSec) * 100)));
      if (elapsed >= totalSec) {
        resolve();
        return;
      }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });

  recorder.stop();
  return donePromise;
}
