/// <reference lib="webworker" />

interface TileRequestTask {
  key: string;
  url: string;
  fallbackUrl?: string;
}

type TileWorkerIncomingMessage =
  | { type: 'request'; key: string; url: string; fallbackUrl?: string }
  | { type: 'cancel'; keys: string[] }
  | { type: 'cancelAll' };

const MAX_CONCURRENT_FETCHES = 6;
const pendingQueue: TileRequestTask[] = [];
const queuedKeys = new Set<string>();
const activeControllers = new Map<string, AbortController>();

function pumpQueue(): void {
  while (activeControllers.size < MAX_CONCURRENT_FETCHES && pendingQueue.length > 0) {
    // LIFO within current batch ensures newest zoomed view starts downloading first
    const task = pendingQueue.pop()!;
    queuedKeys.delete(task.key);
    void startTileFetch(task);
  }
}

async function fetchImageBlob(
  url: string,
  signal: AbortSignal
): Promise<Blob | null> {
  const response = await fetch(url, {
    mode: 'cors',
    credentials: 'omit',
    cache: 'force-cache',
    signal,
  });
  if (!response.ok) {
    return null;
  }
  return response.blob();
}

async function startTileFetch(task: TileRequestTask): Promise<void> {
  const { key, url, fallbackUrl } = task;
  const controller = new AbortController();
  activeControllers.set(key, controller);

  try {
    let blob = await fetchImageBlob(url, controller.signal);
    if (!blob && fallbackUrl && !controller.signal.aborted) {
      blob = await fetchImageBlob(fallbackUrl, controller.signal);
    }
    if (!blob || controller.signal.aborted) {
      if (!controller.signal.aborted) {
        postMessage({ type: 'error', key });
      }
      return;
    }

    // Three.js skips UNPACK_FLIP_Y_WEBGL for ImageBitmap, so flip vertically here
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY' });
    if (controller.signal.aborted) {
      bitmap.close();
      return;
    }

    postMessage({ type: 'loaded', key, bitmap }, [bitmap]);
  } catch {
    if (!controller.signal.aborted) {
      postMessage({ type: 'error', key });
    }
  } finally {
    if (activeControllers.get(key) === controller) {
      activeControllers.delete(key);
    }
    pumpQueue();
  }
}

function cancelKeys(keys: string[]): void {
  if (keys.length === 0) return;
  const cancelSet = new Set(keys);

  for (let i = pendingQueue.length - 1; i >= 0; i--) {
    const k = pendingQueue[i].key;
    if (cancelSet.has(k)) {
      pendingQueue.splice(i, 1);
      queuedKeys.delete(k);
    }
  }

  for (const key of keys) {
    const controller = activeControllers.get(key);
    if (controller) {
      controller.abort();
      activeControllers.delete(key);
    }
  }
}

addEventListener('message', (event: MessageEvent<TileWorkerIncomingMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'request') {
    if (activeControllers.has(msg.key) || queuedKeys.has(msg.key)) {
      return;
    }
    queuedKeys.add(msg.key);
    pendingQueue.push({ key: msg.key, url: msg.url, fallbackUrl: msg.fallbackUrl });
    pumpQueue();
    return;
  }

  if (msg.type === 'cancel') {
    cancelKeys(msg.keys);
    return;
  }

  if (msg.type === 'cancelAll') {
    pendingQueue.length = 0;
    queuedKeys.clear();
    for (const controller of activeControllers.values()) {
      controller.abort();
    }
    activeControllers.clear();
  }
});
