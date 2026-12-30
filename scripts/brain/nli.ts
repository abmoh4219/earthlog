// Loads the judge. Only this file touches the package that exists in the news job alone.
import type { Ask } from "./judge.ts";
import { folder, JUDGE, MODELS_DIR, wrongFiles } from "./models.ts";

/** Order of the model's answers, from its config.json (id2label), whose hash is pinned. */
const CONTRADICTION = 0;
const ENTAILMENT = 1;

export async function loadJudge(dir = MODELS_DIR): Promise<Ask> {
  const wrong = await wrongFiles(JUDGE, dir);
  if (wrong.length) throw new Error(`model files missing or changed: ${wrong.join(", ")}`);
  const { AutoModelForSequenceClassification, AutoTokenizer, env } = await import(
    "@huggingface/transformers"
  );
  env.allowRemoteModels = false;
  env.localModelPath = dir;
  const name = folder(JUDGE);
  const tokens = await AutoTokenizer.from_pretrained(name);
  const model = await AutoModelForSequenceClassification.from_pretrained(name, {
    // "fp32" only means: add nothing to the file's name. The file itself is the quantized one.
    dtype: "fp32",
    model_file_name: "model_quint8_avx2",
    device: "cpu",
    session_options: { intraOpNumThreads: 2 },
  });
  return async (words, caption) => {
    const { logits } = await model(tokens([words], { text_pair: [caption], truncation: true }));
    const top = Math.max(...logits.data);
    const e = [...logits.data].map((x) => Math.exp(x - top));
    const sum = e.reduce((a, b) => a + b, 0);
    return {
      support: (e[ENTAILMENT] ?? 0) / sum,
      conflict: (e[CONTRADICTION] ?? 0) / sum,
    };
  };
}
