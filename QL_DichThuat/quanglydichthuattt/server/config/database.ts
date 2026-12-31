import fs from 'fs';
import path from 'path';
import { MongoClient, type Db } from 'mongodb';
import type { DatabaseSchema } from '../models/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'dichhoso-db.json');

export const COLLECTION_NAMES = [
  'users',
  'languages',
  'dossiers',
  'constraints',
  'versions',
  'analyses',
  'clientRequests',
  'customers',
  'collaborators',
  'quotes',
  'transactions',
  'handovers',
  'calendarEvents',
  'tickets',
  'notifications',
  'auditLogs',
  'settings',
] as const;

type CollectionName = (typeof COLLECTION_NAMES)[number];

const EMPTY_DB: DatabaseSchema = {
  users: [],
  languages: [],
  dossiers: [],
  constraints: [],
  versions: [],
  analyses: [],
  clientRequests: [],
  customers: [],
  collaborators: [],
  quotes: [],
  transactions: [],
  handovers: [],
  calendarEvents: [],
  tickets: [],
  notifications: [],
  auditLogs: [],
  settings: [],
};

let cache: DatabaseSchema | null = null;
let mongoClient: MongoClient | null = null;
let mongoDb: Db | null = null;
let mongoDbName = 'quanlydichthuat';
let mongoStatus: 'disabled' | 'connected' | 'error' = 'disabled';
let mongoSyncQueue: Promise<void> = Promise.resolve();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function normalizeSchema(parsed: Partial<DatabaseSchema> | null | undefined): DatabaseSchema {
  return {
    users: Array.isArray(parsed?.users) ? parsed.users : [],
    languages: Array.isArray(parsed?.languages) ? parsed.languages : [],
    dossiers: Array.isArray(parsed?.dossiers) ? parsed.dossiers : [],
    constraints: Array.isArray(parsed?.constraints) ? parsed.constraints : [],
    versions: Array.isArray(parsed?.versions) ? parsed.versions : [],
    analyses: Array.isArray(parsed?.analyses) ? parsed.analyses : [],
    clientRequests: Array.isArray(parsed?.clientRequests) ? parsed.clientRequests : [],
    customers: Array.isArray(parsed?.customers) ? parsed.customers : [],
    collaborators: Array.isArray(parsed?.collaborators) ? parsed.collaborators : [],
    quotes: Array.isArray(parsed?.quotes) ? parsed.quotes : [],
    transactions: Array.isArray(parsed?.transactions) ? parsed.transactions : [],
    handovers: Array.isArray(parsed?.handovers) ? parsed.handovers : [],
    calendarEvents: Array.isArray(parsed?.calendarEvents) ? parsed.calendarEvents : [],
    tickets: Array.isArray(parsed?.tickets) ? parsed.tickets : [],
    notifications: Array.isArray(parsed?.notifications) ? parsed.notifications : [],
    auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
    settings: Array.isArray(parsed?.settings) ? parsed.settings : [],
  };
}

function readLocalSnapshot(): DatabaseSchema {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    return structuredClone(EMPTY_DB);
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return normalizeSchema(JSON.parse(raw) as Partial<DatabaseSchema>);
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

function writeLocalSnapshot(data: DatabaseSchema): void {
  ensureDataDir();
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempPath, DB_FILE);
}

async function ensureCollectionsExist(db: Db): Promise<void> {
  const existing = await db.listCollections({}, { nameOnly: true }).toArray();
  const names = new Set(existing.map((c) => c.name));
  for (const name of COLLECTION_NAMES) {
    if (!names.has(name)) {
      await db.createCollection(name);
    }
  }
}

async function flushCollectionToMongo(db: Db, name: CollectionName, docs: Array<{ id: string }>): Promise<void> {
  const col = db.collection<Record<string, unknown>>(name);
  const currentIds = docs.map((d) => d.id);
  if (currentIds.length === 0) {
    await col.deleteMany({});
    return;
  }
  await col.deleteMany({ id: { $nin: currentIds } });
  const ops = docs.map((doc) => ({
    replaceOne: {
      filter: { id: doc.id },
      replacement: { ...doc } as Record<string, unknown>,
      upsert: true,
    },
  }));
  await col.bulkWrite(ops, { ordered: false });
}

function enqueueMongoSync(): void {
  if (!mongoDb || !cache) {
    return;
  }
  const dbRef = mongoDb;
  const snapshot = structuredClone(cache);
  mongoSyncQueue = mongoSyncQueue
    .then(async () => {
      for (const name of COLLECTION_NAMES) {
        await flushCollectionToMongo(
          dbRef,
          name,
          snapshot[name] as unknown as Array<{ id: string }>,
        );
      }
    })
    .catch((err) => {
      console.error(
        'MongoDB Atlas sync error:',
        err instanceof Error ? err.message : 'Unknown sync error',
      );
    });
}

export async function initDatabase(): Promise<void> {
  const rawUri = process.env.MONGODB_URI?.trim() || '';
  mongoDbName = process.env.MONGODB_DB_NAME?.trim() || 'quanlydichthuat';

  if (!rawUri) {
    mongoStatus = 'disabled';
    cache = readLocalSnapshot();
    if (!fs.existsSync(DB_FILE)) {
      writeLocalSnapshot(cache);
    }
    return;
  }

  if (!rawUri.startsWith('mongodb://') && !rawUri.startsWith('mongodb+srv://')) {
    console.error('MONGODB_URI is invalid (must start with mongodb:// or mongodb+srv://). Falling back to local store.');
    mongoStatus = 'error';
    cache = readLocalSnapshot();
    return;
  }

  try {
    const client = new MongoClient(rawUri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
    });
    await client.connect();
    const db = client.db(mongoDbName);
    await db.command({ ping: 1 });
    await ensureCollectionsExist(db);

    const loaded = structuredClone(EMPTY_DB);
    let totalDocs = 0;
    for (const name of COLLECTION_NAMES) {
      const docs = await db.collection(name).find({}, { projection: { _id: 0 } }).toArray();
      (loaded as unknown as Record<string, unknown[]>)[name] = docs;
      totalDocs += docs.length;
    }

    mongoClient = client;
    mongoDb = db;
    mongoStatus = 'connected';
    cache = loaded;

    // Auto-migrate existing local data into empty MongoDB Atlas database on first connection.
    if (totalDocs === 0 && fs.existsSync(DB_FILE)) {
      const local = readLocalSnapshot();
      const localTotal = COLLECTION_NAMES.reduce((sum, n) => sum + local[n].length, 0);
      if (localTotal > 0) {
        cache = local;
        enqueueMongoSync();
        await mongoSyncQueue;
        console.log(`Migrated ${localTotal} local records to MongoDB Atlas database "${mongoDbName}".`);
      }
    }

    console.log(`Connected to MongoDB Atlas database "${mongoDbName}" (${COLLECTION_NAMES.length} collections ready).`);
  } catch (err) {
    mongoStatus = 'error';
    mongoClient = null;
    mongoDb = null;
    // Never log connection string or credentials.
    console.error(
      'Unable to connect to MongoDB Atlas; falling back to local store:',
      err instanceof Error ? err.message : 'Connection failed',
    );
    cache = readLocalSnapshot();
  }
}

export async function syncDbNow(): Promise<void> {
  if (mongoDb && cache) {
    enqueueMongoSync();
    await mongoSyncQueue;
  }
}

export async function closeDatabase(): Promise<void> {
  await mongoSyncQueue;
  if (mongoClient) {
    await mongoClient.close();
    mongoClient = null;
    mongoDb = null;
  }
}

export function getDb(): DatabaseSchema {
  if (cache) {
    return cache;
  }
  cache = readLocalSnapshot();
  if (!fs.existsSync(DB_FILE)) {
    writeLocalSnapshot(cache);
  }
  return cache;
}

export function saveDb(): void {
  if (!cache) {
    return;
  }
  writeLocalSnapshot(cache);
  if (mongoDb) {
    enqueueMongoSync();
  }
}

export function getDatabaseEngineInfo(): {
  engine: string;
  mode: string;
  databaseName: string;
  mongoStatus: 'disabled' | 'connected' | 'error';
  collections: string[];
} {
  return {
    engine:
      mongoStatus === 'connected'
        ? `MongoDB Atlas (${mongoDbName})`
        : 'Document Store (MongoDB Schema Compatible)',
    mode: mongoStatus === 'connected' ? 'mongodb_atlas' : 'local_json',
    databaseName: mongoDbName,
    mongoStatus,
    collections: [...COLLECTION_NAMES],
  };
}
