import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || '';

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongoose: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongoose ?? { conn: null, promise: null };
if (process.env.NODE_ENV !== 'production') global.mongoose = cached;

/** True if error is due to MongoDB topology (e.g. ReplicaSetNoPrimary, no primary elected) */
export function isMongoConnectionError(e: unknown): boolean {
  const err = e as { name?: string; message?: string; reason?: { type?: string } };
  if (err?.name === 'MongoServerSelectionError') return true;
  if (err?.reason?.type === 'ReplicaSetNoPrimary') return true;
  if (typeof err?.message === 'string' && /ReplicaSetNoPrimary|ECONNREFUSED|ENOTFOUND|connection/i.test(err.message)) return true;
  return false;
}

/** Clear cached connection so next connectDB() retries (e.g. after cluster recovery) */
export function clearConnectionCache(): void {
  cached.conn = null;
  cached.promise = null;
}

export async function connectDB(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is not set in environment');
  }
  if (!cached.promise) {
    cached.promise = mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
    }).catch((e) => {
      cached.promise = null;
      throw e;
    });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}
