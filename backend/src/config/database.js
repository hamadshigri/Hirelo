import mongoose from "mongoose";

let connectionPromise = null;

mongoose.connection.on("disconnected", () => {
  connectionPromise = null;
});

export async function connectDatabase() {
  const { MONGODB_URI } = process.env;
  if (!MONGODB_URI) {
    console.warn("MONGODB_URI is not set; starting API without a database.");
    return false;
  }

  if (mongoose.connection.readyState === 1) return true;
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
    }).then(() => {
      console.log("Connected to MongoDB.");
      return true;
    }).catch((error) => {
      connectionPromise = null;
      throw error;
    });
  }

  return connectionPromise;
}

export function getDatabaseStatus() {
  return ["disconnected", "connected", "connecting", "disconnecting"][mongoose.connection.readyState] ?? "unknown";
}
