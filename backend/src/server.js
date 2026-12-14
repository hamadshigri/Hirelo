import "dotenv/config";
import app from "./app.js";
import { connectDatabase } from "./config/database.js";

const port = Number(process.env.PORT) || 5000;
const isProduction = process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
if (isProduction && !process.env.MONGODB_URI) {
  console.error("MONGODB_URI must be configured in production.");
  process.exit(1);
}

if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET) < 32) {
  console.error("JWT_SECRET must be set to a random value of at least 32 bytes.");
  process.exit(1);
}

try {
  await connectDatabase();
} catch (error) {
  console.error("MongoDB connection failed:", error.message);
  process.exit(1);
}

app.listen(port, () => console.log(`Hirelo API listening on http://localhost:${port}`));
