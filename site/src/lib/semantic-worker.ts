interface VectorEntry {
  slug: string;
  scale: number;
  values: number[];
}

interface VectorsPayload {
  available: boolean;
  model: string;
  dim: number;
  entries: VectorEntry[];
}

type ExtractorFn = (
  text: string,
  options: { pooling: 'mean'; normalize: boolean }
) => Promise<{ data: Float32Array }>;

let extractor: ExtractorFn | null = null;
let cachedVectors: Array<{ slug: string; vec: Float32Array }> | null = null;
let modelId = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';

function dequantize(entry: VectorEntry): Float32Array {
  const arr = new Float32Array(entry.values.length);
  for (let i = 0; i < entry.values.length; i++) {
    arr[i] = entry.values[i] * entry.scale;
  }
  return arr;
}

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

async function init(vectorsUrl: string) {
  self.postMessage({ type: 'status', status: 'loading', message: 'Fetching vector index...' });
  const res = await fetch(vectorsUrl);
  if (!res.ok) throw new Error(`Failed to fetch vectors (${res.status})`);
  const payload = (await res.json()) as VectorsPayload;

  if (!payload.available || !payload.entries.length) {
    self.postMessage({
      type: 'status',
      status: 'unavailable',
      message: 'Semantic vectors not built in this environment',
    });
    return;
  }

  modelId = payload.model || modelId;
  cachedVectors = payload.entries.map((e) => ({
    slug: e.slug,
    vec: dequantize(e),
  }));

  self.postMessage({
    type: 'status',
    status: 'loading',
    message: 'Loading multilingual model (cached after first use)...',
  });

  const transformersUrl = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.0';
  const { pipeline } = await import(/* @vite-ignore */ transformersUrl);
  extractor = (await pipeline('feature-extraction', modelId, {
    dtype: 'q8',
  })) as ExtractorFn;

  self.postMessage({ type: 'status', status: 'ready', message: 'Semantic ready' });
}

self.addEventListener('message', async (event: MessageEvent) => {
  const data = event.data;
  try {
    if (data.type === 'init') {
      if (!extractor || !cachedVectors) {
        await init(data.vectorsUrl);
      } else {
        self.postMessage({ type: 'status', status: 'ready', message: 'Semantic ready' });
      }
      return;
    }

    if (data.type === 'query') {
      if (!extractor || !cachedVectors) return;
      const output = await extractor(data.query, { pooling: 'mean', normalize: true });
      const qVec = output.data;
      const results = cachedVectors
        .map((item) => ({
          slug: item.slug,
          score: dot(qVec, item.vec),
        }))
        .filter((r) => r.score > 0.22)
        .sort((a, b) => b.score - a.score);

      self.postMessage({
        type: 'results',
        requestId: data.requestId,
        results,
      });
    }
  } catch (err) {
    self.postMessage({
      type: 'status',
      status: 'error',
      message: err instanceof Error ? err.message : 'Semantic worker error',
    });
  }
});
