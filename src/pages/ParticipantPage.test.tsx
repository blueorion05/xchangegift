import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ParticipantContext } from "../../shared/contracts";
import { AuthProvider } from "../auth/AuthProvider";
import { ParticipantPage } from "./ParticipantPage";
import { lookupParticipant, revealParticipant } from "../lib/api";

vi.mock("../lib/api", () => {
  class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
      super(message);
      this.name = "ApiError";
      this.status = status;
    }
  }

  return {
    ApiError,
    apiErrorMessage: (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback,
    lookupParticipant: vi.fn(),
    revealParticipant: vi.fn(),
  };
});

const pendingContext: ParticipantContext = {
  eventName: "Winter exchange",
  participantName: "Avery",
  rules: {
    exchangeDate: null,
    budget: null,
    currency: "PHP",
    categoryMode: "none",
    sharedCategory: null,
    categories: [],
    instructions: null,
  },
  drawn: false,
};

const drawnContext: ParticipantContext = {
  ...pendingContext,
  drawn: true,
  result: { recipientName: "Morgan", category: null },
};

const token = "a".repeat(43);

function renderParticipantPage() {
  return render(
    <AuthProvider>
      <MemoryRouter>
        <ParticipantPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("ParticipantPage", () => {
  beforeEach(() => {
    window.location.hash = `#${token}`;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("reveals the existing result once and lets the participant hide and show it", async () => {
    vi.mocked(lookupParticipant).mockResolvedValue(pendingContext);
    vi.mocked(revealParticipant).mockResolvedValue(drawnContext);
    renderParticipantPage();

    fireEvent.click(await screen.findByRole("button", { name: "Reveal your recipient for Winter exchange" }));

    expect(await screen.findByText("Morgan")).toBeTruthy();
    expect(revealParticipant).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /hide result/i }));
    expect(screen.getByText("Your result is tucked away.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /show result again/i }));
    expect(screen.getByText("Morgan")).toBeTruthy();
    expect(revealParticipant).toHaveBeenCalledTimes(1);
  });

  it("restores the same result after a page refresh without revealing again", async () => {
    vi.mocked(lookupParticipant).mockResolvedValueOnce(drawnContext);
    const firstRender = renderParticipantPage();
    expect(await screen.findByText("Morgan")).toBeTruthy();
    firstRender.unmount();

    vi.mocked(lookupParticipant).mockResolvedValueOnce(drawnContext);
    renderParticipantPage();

    expect(await screen.findByText("Morgan")).toBeTruthy();
    expect(revealParticipant).not.toHaveBeenCalled();
  });

  it("offers a retry instead of labeling a network failure as an invalid link", async () => {
    vi.mocked(lookupParticipant)
      .mockRejectedValueOnce(new Error("Service unavailable"))
      .mockResolvedValueOnce(pendingContext);
    renderParticipantPage();

    expect(await screen.findByText("Service unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Reveal your recipient for Winter exchange" })).toBeTruthy();
    });
  });
});
