import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, getHostEvents } from "./api";

describe("API response handling", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("explains when Vite serves an API module instead of running the route", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("export default function handler() {}", {
          headers: { "Content-Type": "text/javascript" },
        }),
      ),
    );

    await expect(getHostEvents("host-token")).rejects.toThrow(
      new ApiError(
        "Vite is serving the frontend without API routes. Run `vercel dev` and open its URL (usually http://localhost:3000).",
        502,
      ),
    );
  });
});
