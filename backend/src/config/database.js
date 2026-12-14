import mongoose from "mongoose";

export async function connectDatabase() {
  const { MONGODB_URI } = process.env;
  if (!MONGODB_URI) {
    console.warn("MONGODB_URI is not set; starting API without a database.");
    return false;
  }

  await mongoose.connect(MONGODB_URI);
  console.log("Connected to MongoDB.");
  return true;
}

export function getDatabaseStatus() {
  return ["disconnected", "connected", "connecting", "disconnecting"][mongoose.connection.readyState] ?? "unknown";
}
