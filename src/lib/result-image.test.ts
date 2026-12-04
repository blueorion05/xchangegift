import { describe, expect, it } from "vitest";
import type { ParticipantResultContext } from "../../shared/contracts";
import { createParticipantResultSvg, createParticipantResultSvgDataUrl } from "./result-image";

const resultContext: ParticipantResultContext = {
  eventName: "Winter exchange",
  participantName: "Jhudiel",
  rules: {
    exchangeDate: null,
    budget: null,
    currency: "PHP",
    categoryMode: "none",
    sharedCategory: null,
    categories: [],
    instructions: null,
  },
  result: { recipientName: "Morgan & Alex <3", category: "Something handmade" },
};

describe("createParticipantResultSvg", () => {
  it("renders a shareable image with escaped result details", () => {
    const svg = createParticipantResultSvg(resultContext);

    expect(svg).toContain("Winter exchange");
    expect(svg).toContain("Morgan &amp; Alex &lt;3");
    expect(svg).toContain("Something handmade");
    expect(svg).toContain("Keep it a secret until the event.");
    expect(svg).toContain("app made with love by ProjectOrion");
    expect(svg).not.toContain("Morgan & Alex <3");
  });

  it("omits the category when no category was assigned", () => {
    const svg = createParticipantResultSvg({
      ...resultContext,
      result: { recipientName: "Morgan", category: null },
    });

    expect(svg).toContain(">Morgan</tspan>");
    expect(svg).not.toContain("class=\"category\"");
  });

  it("uses a data URL for rendering under the deployed image CSP", () => {
    const dataUrl = createParticipantResultSvgDataUrl(resultContext);

    expect(dataUrl.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(decodeURIComponent(dataUrl.slice(dataUrl.indexOf(",") + 1)))
      .toBe(createParticipantResultSvg(resultContext));
  });
});
