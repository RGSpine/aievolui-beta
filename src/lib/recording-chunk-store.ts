/**
 * Gravação POR CHUNKS com persistência local (OPFS → IndexedDB → memória).
 *
 * PROBLEMA QUE RESOLVE
 * Hoje o `MediaRecorder` acumula tudo em memória (`chunksRef`). Se o Android
 * mata a aba (troca de app, tela apagada, pressão de memória, chamada), os
 * bytes já gravados são perdidos e a consulta inteira se perde.
 *
 * COMO RESOLVE
 * Cada `dataavailable` (timeslice de 1 s) é gravado IMEDIATAMENTE num dos
 * backends abaixo e indexado por `sessionId`. Se a página morrer, ao reabrir:
 *  - a sessão órfã é listada (`listRecoverableSessions`);
 *  - o paciente vê "recuperei X minutos da consulta anterior" e pode enviar.
 *
 * Backends, em ordem de preferência:
 *  1. **OPFS** (`navigator.storage.getDirectory`) — streaming sync, sem limite
 *     de quota arbitrário além da quota do origin. Chrome Android 108+ / Safari 17+.
 *  2. **IndexedDB** — fallback universal e mais testável. Grava um registro por
 *     chunk (`chunks` store, chave `[sessionId, seq]`).
 *  3. **Memória** — último recurso (SSR/ambiente de teste). Não sobrevive a reload.
 *
 * FORMATO
 * WebM/Opus com timeslice de 1 s é decodificável em chunks concatenados desde
 * que o primeiro chunk (com o header EBML) esteja presente — por isso o chunk 0
 * é gravado com prioridade e a remontagem sempre começa nele.
 *
 * LGPD: os bytes ficam no dispositivo do paciente até o envio; apagamos a sessão
 * assim que o upload termina com sucesso (`clearSession`).
 */

export type ChunkStoreBackend = "opfs" | "indexeddb" | "memory";

export type RecordingSession = {
  sessionId: string;
  healthProfileId: string;
  mimeType: string;
  startedAt: number;
  updatedAt: number;
  chunkCount: number;
  byteSize: number;
  /** Duração acumulada em segundos (soma dos timeslices). */
  elapsedSec: number;
};

export type ChunkStore = {
  backend: ChunkStoreBackend;
  createSession(input: {
    sessionId: string;
    healthProfileId: string;
    mimeType: string;
  }): Promise<void>;
  appendChunk(sessionId: string, seq: number, blob: Blob): Promise<void>;
  /** Duração corrente — usado no heartbeat de recuperação. */
  touchSession(
    sessionId: string,
    patch: { elapsedSec: number },
  ): Promise<void>;
  listSessions(): Promise<RecordingSession[]>;
  /** Concatena todos os chunks na ordem, começando pelo 0. */
  assembleSession(sessionId: string): Promise<{ blob: Blob; meta: RecordingSession } | null>;
  clearSession(sessionId: string): Promise<void>;
  /** Apaga sessões mais antigas que `maxAgeMs` (higiene de quota). */
  prune(maxAgeMs: number): Promise<number>;
};

const DB_NAME = "aievolui-recording";
const DB_VERSION = 1;
const CHUNKS_STORE = "chunks";
const META_STORE = "sessions";

/** Sessão sem atividade por 24 h é lixo — o paciente já teria enviado. */
export const RECORDING_SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function isOpfsAvailable(): boolean {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.storage) &&
    typeof navigator.storage.getDirectory === "function"
  );
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CHUNKS_STORE)) {
        const chunks = db.createObjectStore(CHUNKS_STORE, {
          keyPath: ["sessionId", "seq"],
        });
        chunks.createIndex("bySession", "sessionId");
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: "sessionId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function tx<T>(
  db: IDBDatabase,
  store: string,
  mode: IDBTransactionMode,
  fn: (objectStore: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = fn(transaction.objectStore(store));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

type ChunkRecord = {
  sessionId: string;
  seq: number;
  blob: Blob;
  at: number;
};

// ── IndexedDB ────────────────────────────────────────────────────────────────
function createIndexedDbStore(): ChunkStore {
  return {
    backend: "indexeddb",
    async createSession({ sessionId, healthProfileId, mimeType }) {
      const db = await openDb();
      try {
        const now = Date.now();
        await tx(db, META_STORE, "readwrite", (store) =>
          store.put({
            sessionId,
            healthProfileId,
            mimeType,
            startedAt: now,
            updatedAt: now,
            chunkCount: 0,
            byteSize: 0,
            elapsedSec: 0,
          } satisfies RecordingSession),
        );
      } finally {
        db.close();
      }
    },
    async appendChunk(sessionId, seq, blob) {
      const db = await openDb();
      try {
        const record: ChunkRecord = { sessionId, seq, blob, at: Date.now() };
        await tx(db, CHUNKS_STORE, "readwrite", (store) => store.put(record));
        const meta = (await tx<RecordingSession | undefined>(
          db,
          META_STORE,
          "readonly",
          (store) => store.get(sessionId) as IDBRequest<RecordingSession | undefined>,
        )) ?? null;
        if (meta) {
          meta.chunkCount += 1;
          meta.byteSize += blob.size;
          meta.updatedAt = Date.now();
          await tx(db, META_STORE, "readwrite", (store) => store.put(meta));
        }
      } finally {
        db.close();
      }
    },
    async touchSession(sessionId, patch) {
      const db = await openDb();
      try {
        const meta = await tx<RecordingSession | undefined>(
          db,
          META_STORE,
          "readonly",
          (store) => store.get(sessionId) as IDBRequest<RecordingSession | undefined>,
        );
        if (!meta) return;
        await tx(db, META_STORE, "readwrite", (store) =>
          store.put({ ...meta, ...patch, updatedAt: Date.now() }),
        );
      } finally {
        db.close();
      }
    },
    async listSessions() {
      const db = await openDb();
      try {
        const rows = await tx<RecordingSession[]>(db, META_STORE, "readonly", (store) =>
          store.getAll() as IDBRequest<RecordingSession[]>,
        );
        return rows.sort((a, b) => b.updatedAt - a.updatedAt);
      } finally {
        db.close();
      }
    },
    async assembleSession(sessionId) {
      const db = await openDb();
      try {
        const meta = await tx<RecordingSession | undefined>(
          db,
          META_STORE,
          "readonly",
          (store) => store.get(sessionId) as IDBRequest<RecordingSession | undefined>,
        );
        if (!meta) return null;
        const rows = await tx<ChunkRecord[]>(db, CHUNKS_STORE, "readonly", (store) =>
          store.index("bySession").getAll(sessionId) as IDBRequest<ChunkRecord[]>,
        );
        const ordered = rows.sort((a, b) => a.seq - b.seq);
        if (ordered.length === 0 || ordered[0]!.seq !== 0) return null;
        return {
          blob: new Blob(
            ordered.map((row) => row.blob),
            { type: meta.mimeType || "audio/webm" },
          ),
          meta,
        };
      } finally {
        db.close();
      }
    },
    async clearSession(sessionId) {
      const db = await openDb();
      try {
        const keys = await tx<IDBValidKey[]>(db, CHUNKS_STORE, "readonly", (store) =>
          store.index("bySession").getAllKeys(sessionId) as IDBRequest<IDBValidKey[]>,
        );
        await Promise.all(
          keys.map((key) =>
            tx(db, CHUNKS_STORE, "readwrite", (store) => store.delete(key)),
          ),
        );
        await tx(db, META_STORE, "readwrite", (store) => store.delete(sessionId));
      } finally {
        db.close();
      }
    },
    async prune(maxAgeMs) {
      const sessions = await this.listSessions();
      const cutoff = Date.now() - maxAgeMs;
      let removed = 0;
      for (const session of sessions) {
        if (session.updatedAt < cutoff) {
          await this.clearSession(session.sessionId);
          removed += 1;
        }
      }
      return removed;
    },
  };
}

// ── OPFS ─────────────────────────────────────────────────────────────────────
const OPFS_ROOT = "recordings";

function createOpfsStore(): ChunkStore {
  const dirs = new Map<string, FileSystemDirectoryHandle>();

  async function sessionDir(sessionId: string): Promise<FileSystemDirectoryHandle> {
    const cached = dirs.get(sessionId);
    if (cached) return cached;
    const root = await navigator.storage.getDirectory();
    const recordings = await root.getDirectoryHandle(OPFS_ROOT, { create: true });
    const dir = await recordings.getDirectoryHandle(sessionId, { create: true });
    dirs.set(sessionId, dir);
    return dir;
  }

  async function readMeta(sessionId: string): Promise<RecordingSession | null> {
    try {
      const dir = await sessionDir(sessionId);
      const file = await dir.getFileHandle("meta.json");
      const blob = await file.getFile();
      return JSON.parse(await blob.text()) as RecordingSession;
    } catch {
      return null;
    }
  }

  async function writeMeta(sessionId: string, meta: RecordingSession) {
    const dir = await sessionDir(sessionId);
    const file = await dir.getFileHandle("meta.json", { create: true });
    const writable = await file.createWritable();
    await writable.write(JSON.stringify(meta));
    await writable.close();
  }

  return {
    backend: "opfs",
    async createSession({ sessionId, healthProfileId, mimeType }) {
      const now = Date.now();
      await writeMeta(sessionId, {
        sessionId,
        healthProfileId,
        mimeType,
        startedAt: now,
        updatedAt: now,
        chunkCount: 0,
        byteSize: 0,
        elapsedSec: 0,
      });
    },
    async appendChunk(sessionId, seq, blob) {
      const dir = await sessionDir(sessionId);
      const name = `${String(seq).padStart(6, "0")}.webm`;
      const file = await dir.getFileHandle(name, { create: true });
      const writable = await file.createWritable();
      await writable.write(blob);
      await writable.close();
      const meta = (await readMeta(sessionId)) ?? null;
      if (meta) {
        meta.chunkCount += 1;
        meta.byteSize += blob.size;
        meta.updatedAt = Date.now();
        await writeMeta(sessionId, meta);
      }
    },
    async touchSession(sessionId, patch) {
      const meta = await readMeta(sessionId);
      if (!meta) return;
      await writeMeta(sessionId, { ...meta, ...patch, updatedAt: Date.now() });
    },
    async listSessions() {
      const root = await navigator.storage.getDirectory();
      const recordings = await root.getDirectoryHandle(OPFS_ROOT, { create: true });
      const sessions: RecordingSession[] = [];
      for await (const [name, handle] of (recordings as unknown as {
        entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
      }).entries()) {
        if (handle.kind !== "directory") continue;
        const meta = await readMeta(name);
        if (meta) sessions.push(meta);
      }
      return sessions.sort((a, b) => b.updatedAt - a.updatedAt);
    },
    async assembleSession(sessionId) {
      const meta = await readMeta(sessionId);
      if (!meta) return null;
      const dir = await sessionDir(sessionId);
      const parts: Blob[] = [];
      let seq = 0;
      for (;;) {
        try {
          const file = await dir.getFileHandle(`${String(seq).padStart(6, "0")}.webm`);
          parts.push(await file.getFile());
          seq += 1;
        } catch {
          break;
        }
      }
      if (seq === 0) return null;
      return {
        blob: new Blob(parts, { type: meta.mimeType || "audio/webm" }),
        meta,
      };
    },
    async clearSession(sessionId) {
      const root = await navigator.storage.getDirectory();
      const recordings = await root.getDirectoryHandle(OPFS_ROOT, { create: true });
      try {
        await recordings.removeEntry(sessionId, { recursive: true });
      } catch {
        /* já removida */
      }
      dirs.delete(sessionId);
    },
    async prune(maxAgeMs) {
      const sessions = await this.listSessions();
      const cutoff = Date.now() - maxAgeMs;
      let removed = 0;
      for (const session of sessions) {
        if (session.updatedAt < cutoff) {
          await this.clearSession(session.sessionId);
          removed += 1;
        }
      }
      return removed;
    },
  };
}

// ── Memória (último recurso) ─────────────────────────────────────────────────
function createMemoryStore(): ChunkStore {
  const sessions = new Map<
    string,
    { meta: RecordingSession; chunks: Map<number, Blob> }
  >();
  return {
    backend: "memory",
    async createSession({ sessionId, healthProfileId, mimeType }) {
      const now = Date.now();
      sessions.set(sessionId, {
        meta: {
          sessionId,
          healthProfileId,
          mimeType,
          startedAt: now,
          updatedAt: now,
          chunkCount: 0,
          byteSize: 0,
          elapsedSec: 0,
        },
        chunks: new Map(),
      });
    },
    async appendChunk(sessionId, seq, blob) {
      const entry = sessions.get(sessionId);
      if (!entry) return;
      entry.chunks.set(seq, blob);
      entry.meta.chunkCount = entry.chunks.size;
      entry.meta.byteSize += blob.size;
      entry.meta.updatedAt = Date.now();
    },
    async touchSession(sessionId, patch) {
      const entry = sessions.get(sessionId);
      if (!entry) return;
      entry.meta = { ...entry.meta, ...patch, updatedAt: Date.now() };
    },
    async listSessions() {
      return [...sessions.values()]
        .map((entry) => entry.meta)
        .sort((a, b) => b.updatedAt - a.updatedAt);
    },
    async assembleSession(sessionId) {
      const entry = sessions.get(sessionId);
      if (!entry || entry.chunks.size === 0) return null;
      const ordered = [...entry.chunks.entries()].sort((a, b) => a[0] - b[0]);
      if (ordered[0]![0] !== 0) return null;
      return {
        blob: new Blob(
          ordered.map(([, blob]) => blob),
          { type: entry.meta.mimeType || "audio/webm" },
        ),
        meta: entry.meta,
      };
    },
    async clearSession(sessionId) {
      sessions.delete(sessionId);
    },
    async prune(maxAgeMs) {
      const cutoff = Date.now() - maxAgeMs;
      let removed = 0;
      for (const [id, entry] of sessions) {
        if (entry.meta.updatedAt < cutoff) {
          sessions.delete(id);
          removed += 1;
        }
      }
      return removed;
    },
  };
}

let cached: ChunkStore | null = null;

export function getChunkStore(): ChunkStore {
  if (cached) return cached;
  if (isOpfsAvailable()) {
    cached = createOpfsStore();
  } else if (isIndexedDbAvailable()) {
    cached = createIndexedDbStore();
  } else {
    cached = createMemoryStore();
  }
  return cached;
}

/** Só para testes: força um backend específico. */
export function __setChunkStoreForTests(store: ChunkStore | null): void {
  cached = store;
}

export function createIndexedDbChunkStore(): ChunkStore {
  return createIndexedDbStore();
}

export function createMemoryChunkStore(): ChunkStore {
  return createMemoryStore();
}

/**
 * Pede armazenamento persistente ao navegador (evita despejo por pressão de
 * quota). Best-effort: o Chrome Android concede sem prompt para apps instalados.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** Novo `sessionId` ordenável e sem colisão entre abas. */
export function newRecordingSessionId(now = Date.now()): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `rec_${now.toString(36)}_${rand}`;
}
