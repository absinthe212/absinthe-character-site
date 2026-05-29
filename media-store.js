window.AbsintheStore = (() => {
  const dbName = "absinthe-archive";
  const dbVersion = 1;
  const storeName = "uploads";

  function createId(kind) {
    const random =
      crypto.randomUUID?.() || `${Math.random().toString(16).slice(2)}-${performance.now().toString(16)}`;
    return `${kind}-${Date.now()}-${random}`;
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(dbName, dbVersion);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(storeName)) {
          const store = db.createObjectStore(storeName, { keyPath: "id" });
          store.createIndex("kind", "kind", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function withStore(mode, action) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const result = action(store);

      transaction.oncomplete = () => {
        db.close();
        resolve(result);
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error);
      };
    });
  }

  function requestToPromise(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function addFiles(files, kind) {
    const items = Array.from(files).map((file) => ({
      id: createId(kind),
      kind,
      title: file.name.replace(/\.[^.]+$/, ""),
      fileName: file.name,
      mime: file.type,
      blob: file,
      createdAt: new Date().toISOString(),
    }));

    await withStore("readwrite", (store) => {
      items.forEach((item) => store.put(item));
    });

    return items;
  }

  async function list(kind) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, "readonly");
      const store = transaction.objectStore(storeName);
      const request = kind ? store.index("kind").getAll(kind) : store.getAll();

      request.onsuccess = () => {
        const items = request.result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        db.close();
        resolve(items);
      };
      request.onerror = () => {
        db.close();
        reject(request.error);
      };
    });
  }

  async function remove(id) {
    await withStore("readwrite", (store) => store.delete(id));
  }

  async function clear() {
    await withStore("readwrite", (store) => store.clear());
  }

  async function exportData() {
    const items = await list();
    const payload = await Promise.all(
      items.map(async (item) => ({
        ...item,
        blob: await blobToDataUrl(item.blob),
      })),
    );

    return {
      name: "absinthe archive export",
      exportedAt: new Date().toISOString(),
      items: payload,
    };
  }

  async function importData(payload) {
    if (!payload || !Array.isArray(payload.items)) return 0;

    const items = await Promise.all(
      payload.items.map(async (item) => ({
        id: item.id || createId(item.kind),
        kind: item.kind,
        title: item.title || "未命名",
        fileName: item.fileName || item.title || "upload",
        mime: item.mime,
        blob: dataUrlToBlob(item.blob, item.mime),
        createdAt: item.createdAt || new Date().toISOString(),
      })),
    );

    await withStore("readwrite", (store) => {
      items.forEach((item) => store.put(item));
    });

    return items.length;
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function dataUrlToBlob(dataUrl, mime) {
    const [header, data] = dataUrl.split(",");
    const type = mime || header.match(/data:(.*?);/)?.[1] || "application/octet-stream";
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type });
  }

  return { addFiles, list, remove, clear, exportData, importData, requestToPromise };
})();
