import { createHash } from "node:crypto";
import type { VercelRequest } from "@vercel/node";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
let callsSinceCleanup = 0;

export function takeRateLimit(key: string, limit: number, windowMs: number): number | null {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  callsSinceCleanup += 1;
  if (callsSinceCleanup >= 256) {
    for (const [bucketKey, value] of buckets) {
      if (value.resetAt <= now) buckets.delete(bucketKey);
    }
    callsSinceCleanup = 0;
  }

  if (bucket.count <= limit) return null;
  return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
}

export function getClientRateLimitKey(request: VercelRequest): string {
  const forwarded = request.headers["x-forwarded-for"];
  const firstAddress = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === "string"
      ? forwarded.split(",")[0]
      : request.socket.remoteAddress ?? "unknown";
  const digest = createHash("sha256").update(firstAddress.trim()).digest("hex");
  return `client:${digest}`;
}
