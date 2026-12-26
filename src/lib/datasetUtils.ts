import type {
  DatasetRow,
  GeneratedFiles,
  Modality,
  ModelArchitecture,
} from '../types/foundry';

export interface DatasetQualityReport {
  totalRows: number;
  uniqueRows: number;
  duplicateCount: number;
  emptyOutputCount: number;
  avgInstructionLength: number;
  avgOutputLength: number;
  uniqueRatioPct: number;
  issues: string[];
}

export function deduplicateRows(rows: DatasetRow[]): {
  cleaned: DatasetRow[];
  removedCount: number;
} {
  const seen = new Set<string>();
  const cleaned: DatasetRow[] = [];
  for (const row of rows) {
    const key = `${row.instruction.trim().toLowerCase()}||${(row.input ?? '').trim().toLowerCase()}`;
    if (!row.instruction.trim() || !row.output.trim() || seen.has(key)) {
      continue;
    }
    seen.add(key);
    cleaned.push({
      ...row,
      instruction: row.instruction.trim(),
      input: row.input?.trim() ?? '',
      output: row.output.trim(),
    });
  }
  return { cleaned, removedCount: Math.max(0, rows.length - cleaned.length) };
}

export function splitDataset(
  rows: DatasetRow[],
  trainRatio = 0.8,
  valRatio = 0.1
): { train: DatasetRow[]; val: DatasetRow[]; test: DatasetRow[] } {
  const clampedTrain = Math.min(0.95, Math.max(0.1, trainRatio));
  const clampedVal = Math.min(0.95 - clampedTrain, Math.max(0, valRatio));
  const trainCount = Math.floor(rows.length * clampedTrain);
  const valCount = Math.floor(rows.length * clampedVal);

  return {
    train: rows.slice(0, trainCount),
    val: rows.slice(trainCount, trainCount + valCount),
    test: rows.slice(trainCount + valCount),
  };
}

export function calculateDatasetQuality(rows: DatasetRow[]): DatasetQualityReport {
  if (rows.length === 0) {
    return {
      totalRows: 0,
      uniqueRows: 0,
      duplicateCount: 0,
      emptyOutputCount: 0,
      avgInstructionLength: 0,
      avgOutputLength: 0,
      uniqueRatioPct: 0,
      issues: ['Dataset is empty. Add rows or run Data Agent synthesis.'],
    };
  }

  const seen = new Set<string>();
  let duplicates = 0;
  let emptyOutputs = 0;
  let instructionChars = 0;
  let outputChars = 0;

  for (const row of rows) {
    const key = `${row.instruction.trim().toLowerCase()}||${(row.input ?? '').trim().toLowerCase()}`;
    if (seen.has(key)) {
      duplicates++;
    } else {
      seen.add(key);
    }
    if (!row.output.trim()) {
      emptyOutputs++;
    }
    instructionChars += row.instruction.length;
    outputChars += row.output.length;
  }

  const issues: string[] = [];
  if (duplicates > 0) issues.push(`${duplicates} duplicate prompt(s) detected.`);
  if (emptyOutputs > 0) issues.push(`${emptyOutputs} row(s) missing target output.`);
  if (rows.length < 10) issues.push('Small sample count (<10 rows); expand before full training.');

  const uniqueRows = seen.size;
  return {
    totalRows: rows.length,
    uniqueRows,
    duplicateCount: duplicates,
    emptyOutputCount: emptyOutputs,
    avgInstructionLength: Math.round(instructionChars / rows.length),
    avgOutputLength: Math.round(outputChars / rows.length),
    uniqueRatioPct: Math.round((uniqueRows / rows.length) * 100),
    issues,
  };
}

export function serializeToJsonl(rows: DatasetRow[]): string {
  return rows
    .map((r) =>
      JSON.stringify({
        instruction: r.instruction,
        input: r.input ?? '',
        output: r.output,
        modality: r.modalityTag,
      })
    )
    .join('\n');
}

export function escapeCsvCell(value: string): string {
  const needsQuote = /[",\n\r]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuote ? `"${escaped}"` : escaped;
}

export function serializeToCsv(rows: DatasetRow[]): string {
  const header = 'id,modality,instruction,input,output';
  const body = rows.map((r) =>
    [
      escapeCsvCell(r.id),
      escapeCsvCell(r.modalityTag),
      escapeCsvCell(r.instruction),
      escapeCsvCell(r.input ?? ''),
      escapeCsvCell(r.output),
    ].join(',')
  );
  return [header, ...body].join('\n');
}

export function generateProjectCodePackage(params: {
  name: string;
  modality: Modality;
  architecture: ModelArchitecture;
  datasetName: string;
  driveMountPath: string;
}): GeneratedFiles {
  const { name, modality, architecture, datasetName, driveMountPath } = params;
  const safeSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'foundry-model';

  const modalityImports =
    modality === 'image'
      ? 'from diffusers import StableDiffusionXLPipeline, DDPMScheduler\nfrom torchvision import transforms'
      : modality === 'video'
        ? 'from diffusers import CogVideoXPipeline, MotionAdapter\nimport imageio'
        : modality === 'audio'
          ? 'import torchaudio\nfrom transformers import AutoProcessor, AutoModelForTextToSpectrogram'
          : 'from transformers import AutoTokenizer, AutoModelForCausalLM, TrainingArguments\nfrom peft import LoraConfig, get_peft_model';

  const trainPy = `"""ModelFoundry Auto-Generated Training Script
Project: ${name} (${modality.toUpperCase()})
Backbone: ${architecture.backbone} | Precision: ${architecture.precision}
Method: ${architecture.trainingMethod} | Format: ${architecture.format}
Storage Mount: ${driveMountPath}
"""
import json
import os
from pathlib import Path
import torch
${modalityImports}

STORAGE_ROOT = Path("${driveMountPath}")
DATASET_PATH = STORAGE_ROOT / "datasets" / "${datasetName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.jsonl"
OUTPUT_DIR = STORAGE_ROOT / "checkpoints" / "${safeSlug}"

CONFIG = {
    "backbone": "${architecture.backbone}",
    "modality": "${modality}",
    "params_b": ${architecture.parameterCountBillions},
    "precision": "${architecture.precision}",
    "learning_rate": "${architecture.hyperparameters.learningRate}",
    "batch_size": ${architecture.hyperparameters.batchSize},
    "epochs": ${architecture.hyperparameters.epochs},
    "optimizer": "${architecture.hyperparameters.optimizer}",
}

def load_records(path: Path):
    if not path.exists():
        raise FileNotFoundError(f"Dataset not found on federated drive: {path}")
    with path.open("r", encoding="utf-8") as f:
        return [json.loads(line) for line in f if line.strip()]

def main():
    device = "cuda" if torch.cuda.is_available() else "cpu"
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    records = load_records(DATASET_PATH)
    print(f"[ModelFoundry] Device={device} | Loaded {len(records)} rows from {DATASET_PATH}")
    print(f"[ModelFoundry] Training config: {json.dumps(CONFIG, indent=2)}")

    # Save reproducible run manifest alongside weights
    (OUTPUT_DIR / "run_manifest.json").write_text(json.dumps({
        "project": "${name}",
        "samples": len(records),
        "config": CONFIG,
        "format": "${architecture.format}",
    }, indent=2), encoding="utf-8")

    # Ready for HuggingFace / Diffusers / PyTorch loop on Colab T4, Kaggle, or local GPU.
    print(f"[ModelFoundry] Checkpoint target ready at: {OUTPUT_DIR}")

if __name__ == "__main__":
    main()
`;

  const inferPy = `"""ModelFoundry Inference Runner — ${name} (${modality})"""
import json
from pathlib import Path

MODEL_DIR = Path("${driveMountPath}/checkpoints/${safeSlug}")

def run_inference(prompt: str):
    manifest_path = MODEL_DIR / "run_manifest.json"
    manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    return {
        "model": "${name}",
        "modality": "${modality}",
        "format": "${architecture.format}",
        "prompt": prompt,
        "manifest_loaded": bool(manifest),
    }

if __name__ == "__main__":
    print(json.dumps(run_inference("Generate a studio-quality sample output."), indent=2))
`;

  const configJson = JSON.stringify(
    {
      model_name: name,
      slug: safeSlug,
      modality,
      storage_federation: {
        mount_path: driveMountPath,
        total_pool_gb: 800,
        accounts: ['drive_a:400GB', 'drive_b:400GB'],
      },
      architecture: {
        backbone: architecture.backbone,
        parameter_count_billions: architecture.parameterCountBillions,
        layers: architecture.layers,
        hidden_size: architecture.hiddenSize,
        context_or_resolution: architecture.contextOrResolution,
        precision: architecture.precision,
        format: architecture.format,
        training_method: architecture.trainingMethod,
      },
      hyperparameters: architecture.hyperparameters,
    },
    null,
    2
  );

  const dockerfile = `FROM pytorch/pytorch:2.4.0-cuda12.4-cudnn9-runtime
WORKDIR /foundry
COPY config.json train.py infer.py ./
RUN pip install --no-cache-dir transformers peft datasets accelerate ${
    modality === 'image' || modality === 'video' ? 'diffusers imageio pillow' : modality === 'audio' ? 'torchaudio soundfile' : 'bitsandbytes safetensors'
  }
CMD ["python3", "train.py"]
`;

  const notebookObj = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      accelerator: 'GPU',
    },
    cells: [
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          `# ModelFoundry — ${name}\n`,
          `Autonomous ${modality.toUpperCase()} model training notebook targeting **${architecture.recommendedGpu}** with federated **400GB + 400GB Drive storage**.`,
        ],
      },
      {
        cell_type: 'code',
        metadata: {},
        execution_count: null,
        outputs: [],
        source: [
          '# Mount Google Drive federation account\n',
          'from google.colab import drive\n',
          'drive.mount("/content/drive")\n',
          `!mkdir -p "${driveMountPath}/datasets" "${driveMountPath}/checkpoints/${safeSlug}"`,
        ],
      },
      {
        cell_type: 'code',
        metadata: {},
        execution_count: null,
        outputs: [],
        source: trainPy.split('\n').map((line) => `${line}\n`),
      },
    ],
  };

  return {
    trainPy,
    inferPy,
    configJson,
    dockerfile,
    notebookJson: JSON.stringify(notebookObj, null, 2),
  };
}
