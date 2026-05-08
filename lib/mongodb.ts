import mongoose from "mongoose";
import dns from "node:dns/promises";

// Fix DNS resolution issues in Cloud Run by using public DNS servers
dns.setServers(["1.1.1.1", "8.8.8.8"]);

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

const globalForMongoose = globalThis as typeof globalThis & {
  mongooseCache?: MongooseCache;
};

const cached =
  globalForMongoose.mongooseCache ??
  (globalForMongoose.mongooseCache = {
    conn: null,
    promise: null
  });

export async function connectMongo() {
  const mongodbUri = process.env.MONGODB_URI;

  if (!mongodbUri) {
    throw new Error("Missing MONGODB_URI. Add it to .env.local.");
  }

  if (cached.conn) {
    return cached.conn;
  }

  cached.promise ??= mongoose.connect(mongodbUri, {
    bufferCommands: false,
    dbName: "lifetwin",
    retryWrites: true,
    w: "majority"
  });

  cached.conn = await cached.promise;
  return cached.conn;
}
