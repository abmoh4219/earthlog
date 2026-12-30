// The open models of the news job (ADR-0034): one exact revision each, every file checked by
// hash before it is used, so nobody can change what judges our captions without a commit here.
//
//   node scripts/brain/models.ts     downloads what is missing or wrong, into scripts/brain/models
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";

export interface Model {
  repo: string;
  revision: string;
  /** Path in the repository, and its SHA-256. */
  files: Record<string, string>;
}

export const MODELS_DIR = join(import.meta.dirname, "models");

/**
 * "Does this source support this sentence?" The authors' own files, Apache-2.0 on their card.
 * The quantized file is an ordinary ONNX model whose numbers were chosen for processors with
 * AVX2; the runtime picks its instructions when it starts, so AVX2 isn't needed to load it.
 */
export const JUDGE: Model = {
  repo: "cross-encoder/nli-deberta-v3-xsmall",
  revision: "a150876415327c80daeff35ca6f68f5ed8cf5c24",
  files: {
    "config.json": "8d9f07bf7ba54a6fc3b1962483056f94c39dcf188db4cf61843e1c88f94b2342",
    "tokenizer_config.json": "f3eecd07c370ef0bf7dd3780d3cd68cf9c8b00c267e21a208ddcd8f82bfec1a6",
    "tokenizer.json": "5124ef2ead1a10a717703bc436de7f353da76d6340e4587719b42b1693707964",
    "onnx/model_quint8_avx2.onnx":
      "21b14751a95520953bfcc607ceeb617de7cbeaeb6d60f4c8966716c743985337",
  },
};

export const folder = (m: Model): string => m.repo.split("/").at(-1) ?? m.repo;

async function sha256(path: string): Promise<string | undefined> {
  const hash = createHash("sha256");
  try {
    await pipeline(createReadStream(path), hash);
    return hash.digest("hex");
  } catch {
    return undefined;
  }
}

/** The files that are missing or aren't exactly the ones we pinned. */
export async function wrongFiles(m: Model, dir = MODELS_DIR): Promise<string[]> {
  const out: string[] = [];
  for (const [file, want] of Object.entries(m.files))
    if ((await sha256(join(dir, folder(m), file))) !== want) out.push(file);
  return out;
}

export type Download = (url: string) => Promise<Uint8Array>;

const download: Download = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
};

/** Downloads what is missing; a file with another hash is never put in place. */
export async function fetchModel(m: Model, dir = MODELS_DIR, get = download): Promise<number> {
  const wanted = await wrongFiles(m, dir);
  for (const file of wanted) {
    const bytes = await get(`https://huggingface.co/${m.repo}/resolve/${m.revision}/${file}`);
    const got = createHash("sha256").update(bytes).digest("hex");
    if (got !== m.files[file]) throw new Error(`${m.repo}/${file} has another hash: ${got}`);
    const path = join(dir, folder(m), file);
    await mkdir(dirname(path), { recursive: true });
    // Written beside it first: a run stopped halfway leaves no half file under the real name.
    await rm(`${path}.part`, { force: true });
    await writeFile(`${path}.part`, bytes);
    await rename(`${path}.part`, path);
  }
  return wanted.length;
}

if (import.meta.main) {
  const n = await fetchModel(JUDGE);
  console.log(`✓ the judge is ready (${n} files downloaded)`);
}
