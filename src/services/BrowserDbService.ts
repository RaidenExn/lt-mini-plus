/**
 * Space-Optimized Compressed Database Cache for Browser (IndexedDB + Native Gzip)
 * Bypasses uncompressed storage to save disk space and enforce security rules.
 * Uses native CompressionStream/DecompressionStream (modern browsers only)
 */

const DB_NAME = "mini_pages_db";
const STORE_NAME = "encounters";
const DB_VERSION = 2;
const MAX_CACHE_BYTES = 50 * 1024 * 1024;

export interface CacheMetadata {
  encounterNo: string;
  patientName: string;
  cachedAt: string;
  sizeBytes: number;
}

interface EncounterRecord {
  id: string;
  patientName: string;
  cachedAt: string;
  payload: ArrayBuffer;
  sizeBytes: number;
}

class BrowserDbService {
  private db: IDBDatabase | null = null;

  async open(): Promise<IDBDatabase> {
    if (this.db) return this.db;

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = request.result;
        const oldVersion = event.oldVersion;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }

        if (oldVersion < 2 && db.objectStoreNames.contains(STORE_NAME)) {
          const store = request.transaction?.objectStore(STORE_NAME);
          if (store) {
            store.createIndex("cachedAt", "cachedAt", { unique: false });
            store.createIndex("sizeBytes", "sizeBytes", { unique: false });
          }
        }
      };

      request.onsuccess = () => {
        this.db = request.result;
        resolve(this.db);
      };

      request.onerror = () => {
        reject(
          new Error(`Failed to open IndexedDB: ${request.error?.message}`),
        );
      };
    });
  }

  private async compress(str: string): Promise<ArrayBuffer> {
    const stream = new Blob([str]).stream();
    const cs = new CompressionStream("gzip");
    const blob = await new Response(stream.pipeThrough(cs)).blob();
    return blob.arrayBuffer();
  }

  private async decompress(buffer: ArrayBuffer): Promise<string> {
    const ds = new DecompressionStream("gzip");
    const stream = new Blob([buffer]).stream().pipeThrough(ds);
    return new Response(stream).text();
  }

  private async enforceQuota(
    db: IDBDatabase,
    incomingSize: number,
  ): Promise<void> {
    const records = await this.getAllRecords(db);
    let total = records.reduce((sum, r) => sum + r.sizeBytes, 0);

    if (total + incomingSize <= MAX_CACHE_BYTES) return;

    records.sort(
      (a, b) => new Date(a.cachedAt).getTime() - new Date(b.cachedAt).getTime(),
    );

    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);

    for (const r of records) {
      if (total + incomingSize <= MAX_CACHE_BYTES) break;
      await new Promise<void>((res, rej) => {
        const req = store.delete(r.id);
        req.onsuccess = () => {
          total -= r.sizeBytes;
          res();
        };
        req.onerror = () => rej(req.error);
      });
    }
  }

  private getAllRecords(db: IDBDatabase): Promise<EncounterRecord[]> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async storeEncounter(
    encounterNo: string,
    patientName: string,
    data: any,
  ): Promise<number> {
    const db = await this.open();
    const jsonStr = JSON.stringify(data);
    const compressed = await this.compress(jsonStr);
    const sizeBytes = compressed.byteLength;

    await this.enforceQuota(db, sizeBytes);

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: EncounterRecord = {
        id: encounterNo.toUpperCase().trim(),
        patientName,
        cachedAt: new Date().toISOString(),
        payload: compressed,
        sizeBytes,
      };
      const req = store.put(record);
      req.onsuccess = () => resolve(sizeBytes);
      req.onerror = () =>
        reject(new Error(`DB write failed: ${req.error?.message}`));
    });
  }

  async getEncounter(
    encounterNo: string,
  ): Promise<{ data: any; cachedAt: string; sizeBytes: number } | null> {
    const db = await this.open();
    const key = encounterNo.toUpperCase().trim();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = async () => {
        const record = req.result as EncounterRecord | undefined;
        if (!record?.payload) return resolve(null);
        try {
          const jsonStr = await this.decompress(record.payload);
          resolve({
            data: JSON.parse(jsonStr),
            cachedAt: record.cachedAt,
            sizeBytes: record.sizeBytes,
          });
        } catch (e: any) {
          reject(new Error(`Decompress failed: ${e.message}`));
        }
      };
      req.onerror = () =>
        reject(new Error(`DB read failed: ${req.error?.message}`));
    });
  }

  async listCached(): Promise<CacheMetadata[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const meta = (req.result || []).map((r: EncounterRecord) => ({
          encounterNo: r.id,
          patientName: r.patientName || "Unknown Patient",
          cachedAt: r.cachedAt,
          sizeBytes: r.sizeBytes,
        }));
        resolve(meta);
      };
      req.onerror = () =>
        reject(new Error(`DB list failed: ${req.error?.message}`));
    });
  }

  async removeEncounter(encounterNo: string): Promise<void> {
    const db = await this.open();
    const key = encounterNo.toUpperCase().trim();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () =>
        reject(new Error(`DB delete failed: ${req.error?.message}`));
    });
  }

  async clearAll(): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).clear();
      req.onsuccess = () => resolve();
      req.onerror = () =>
        reject(new Error(`DB clear failed: ${req.error?.message}`));
    });
  }
}

export const dbService = new BrowserDbService();
