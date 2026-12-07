const runtime = "assets/runtime/";
const revision = "3";

export async function loadImages() {
  return (await request(runtime + "images.json?v=" + revision, { cache: "no-cache" })).json();
}

export async function loadImage(image, report) {
  const buffer = new Uint8Array(image.size);
  let offset = 0;
  for (const part of image.parts) {
    const response = await request(runtime + part + "?v=" + image.digest);
    const reader = response.body.getReader();
    for (let item = await reader.read(); !item.done; item = await reader.read()) {
      buffer.set(item.value, offset);
      offset += item.value.byteLength;
      report(Math.floor(100 * offset / image.size));
    }
  }
  if (offset !== image.size) throw new Error("Образ скачался не полностью.");
  return buffer.buffer;
}

async function request(path, options) {
  const response = await fetch(path, { signal: AbortSignal.timeout(180000), ...options });
  if (!response.ok) throw new Error(`Не удалось скачать ${path} (HTTP ${response.status}).`);
  return response;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("pidoras-linux", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("snapshots");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function stateStore(mode, operation) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = database.transaction("snapshots", mode);
      const request = operation(tx.objectStore("snapshots"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    database.close();
  }
}

export async function saveSnapshot(id, snapshot) {
  await stateStore("readwrite", store => store.put(snapshot, id));
}

export async function loadSnapshot(id) {
  return stateStore("readonly", store => store.get(id));
}

export async function packState(state) {
  const stream = new Blob([state]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

export async function unpackState(blob) {
  const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}
