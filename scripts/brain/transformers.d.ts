// The small part of @huggingface/transformers (Apache-2.0) we use. The package is installed only
// in the news job (ADR-0034), so the site's typecheck needs these few types from us.
declare module "@huggingface/transformers" {
  interface Tensor {
    data: Float32Array;
  }
  interface Options {
    dtype: "fp32";
    model_file_name: string;
    device: "cpu";
    session_options: { intraOpNumThreads: number };
  }
  export const env: { allowRemoteModels: boolean; localModelPath: string };
  export const AutoTokenizer: {
    from_pretrained(
      name: string,
    ): Promise<(text: string[], more: { text_pair: string[]; truncation: boolean }) => object>;
  };
  export const AutoModelForSequenceClassification: {
    from_pretrained(
      name: string,
      o: Options,
    ): Promise<(input: object) => Promise<{ logits: Tensor }>>;
  };
}
