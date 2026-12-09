import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, "../../.env");

function readEnv(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) return map;
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
    map[key] = val;
  }
  return map;
}

async function ping() {
  const env = readEnv(envPath);
  const url = (env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || "";

  if (!url || !key) {
    console.error("[KeepAlive] Missing SUPABASE_URL or API key in WebApp/backend/.env");
    process.exit(1);
  }

  const authRes = await fetch(`${url}/auth/v1/health`, {
    headers: { apikey: key },
  });

  const restRes = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
    },
  });

  console.log(
    `[KeepAlive] ${new Date().toISOString()} auth=${authRes.status} rest=${restRes.status}`,
  );

  if (!authRes.ok || !restRes.ok) {
    process.exit(1);
  }
}

ping().catch((err) => {
  console.error("[KeepAlive] Failed:", err?.message || err);
  process.exit(1);
});
