import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ParticipantEvent, ParticipantResultContext } from "../../shared/contracts";
import { AuthProvider } from "../auth/AuthProvider";
import { ApiError, getParticipantEvent, getParticipantResult, revealParticipant, startParticipantSession } from "../lib/api";
import { ParticipantPage } from "./ParticipantPage";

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
    getParticipantEvent: vi.fn(),
    getParticipantResult: vi.fn(),
    revealParticipant: vi.fn(),
    startParticipantSession: vi.fn(),
  };
});

const eventId = "e".repeat(22);
const averyId = "a".repeat(22);
const jordanId = "j".repeat(22);

const pendingEvent: ParticipantEvent = {
  eventId,
  eventName: "Winter exchange",
  exchangeDate: null,
  budget: null,
  currency: "PHP",
  categoryMode: "none",
  sharedCategory: null,
  categories: [],
  instructions: null,
  drawOpen: true,
  participants: [
    { id: averyId, name: "Avery", status: "pending" },
    { id: jordanId, name: "Jordan", status: "pending" },
  ],
  savedParticipantIds: [],
};

const drawnEvent: ParticipantEvent = {
  ...pendingEvent,
  participants: [
    { id: averyId, name: "Avery", status: "drawn" },
    { id: jordanId, name: "Jordan", status: "drawn" },
  ],
  savedParticipantIds: [averyId],
};

const resultContext: ParticipantResultContext = {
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
  result: { recipientName: "Morgan", category: null },
};

function renderParticipantPage() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[`/draw/${eventId}`]}>
        <Routes>
          <Route element={<ParticipantPage />} path="/draw/:eventId" />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("ParticipantPage", () => {
  beforeEach(() => {
    vi.mocked(getParticipantEvent).mockResolvedValue(pendingEvent);
    vi.mocked(startParticipantSession).mockResolvedValue({ ready: true });
    vi.mocked(revealParticipant).mockResolvedValue(resultContext);
    vi.mocked(getParticipantResult).mockResolvedValue(resultContext);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("does not consume a bunot when choosing or confirming a name", async () => {
    renderParticipantPage();
    fireEvent.click(await screen.findByRole("button", { name: /Avery.*Pending/ }));

    fireEvent.click(screen.getByRole("button", { name: "Confirm selection" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose another name" }));

    expect(startParticipantSession).not.toHaveBeenCalled();
    expect(revealParticipant).not.toHaveBeenCalled();
  });

  it("commits only on unwrap and lets participants hide and re-show the saved result", async () => {
    renderParticipantPage();
    fireEvent.click(await screen.findByRole("button", { name: /Avery.*Pending/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm selection" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, this is me" }));

    fireEvent.click(screen.getByRole("button", { name: "Unwrap the gift for Avery" }));

    expect(await screen.findByText("Morgan")).toBeTruthy();
    expect(startParticipantSession).toHaveBeenCalledWith(eventId, averyId);
    expect(revealParticipant).toHaveBeenCalledWith(eventId, averyId);

    fireEvent.click(screen.getByRole("button", { name: /hide result/i }));
    expect(await screen.findByText("Your result is tucked away.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Morgan")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: /show result again/i }));
    expect(screen.getByText("Morgan")).toBeTruthy();
    expect(revealParticipant).toHaveBeenCalledTimes(1);
  });

  it("restores a completed participant’s saved result without redrawing", async () => {
    vi.mocked(getParticipantEvent).mockResolvedValue(drawnEvent);
    renderParticipantPage();

    const unavailableParticipant = await screen.findByRole("button", { name: /Jordan.*Drawn/ });
    expect(unavailableParticipant.hasAttribute("disabled")).toBe(true);
    fireEvent.click(await screen.findByRole("button", { name: /Avery.*Your saved result/ }));
    fireEvent.click(screen.getByRole("button", { name: "View my saved result" }));

    expect(await screen.findByText("Morgan")).toBeTruthy();
    expect(getParticipantResult).toHaveBeenCalledWith(eventId, averyId);
    expect(revealParticipant).not.toHaveBeenCalled();
  });

  it("keeps new draws unavailable while the host has paused the exchange", async () => {
    vi.mocked(getParticipantEvent).mockResolvedValue({ ...pendingEvent, drawOpen: false });
    renderParticipantPage();

    const notice = await screen.findByText(/The host has paused new draws/);
    expect(notice.textContent?.toLowerCase()).toContain("paused new draws");
    expect(screen.getByRole("button", { name: /Avery.*Pending/ }).hasAttribute("disabled")).toBe(true);
  });

  it("refreshes the invitation when a reset invalidates an in-flight bunutan session", async () => {
    vi.mocked(revealParticipant).mockRejectedValueOnce(new ApiError("This exchange is no longer available.", 404));
    renderParticipantPage();

    fireEvent.click(await screen.findByRole("button", { name: /Avery.*Pending/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm selection" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, this is me" }));
    fireEvent.click(screen.getByRole("button", { name: "Unwrap the gift for Avery" }));

    expect(await screen.findByText(/The exchange changed before your bunot was saved/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Join Winter exchange." })).toBeTruthy();
    expect(getParticipantEvent).toHaveBeenCalledTimes(2);
  });

  it("offers a retry instead of labeling a network failure as an invalid invitation", async () => {
    vi.mocked(getParticipantEvent)
      .mockRejectedValueOnce(new Error("Service unavailable"))
      .mockResolvedValueOnce(pendingEvent);
    renderParticipantPage();

    expect(await screen.findByText("Service unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Avery.*Pending/ })).toBeTruthy();
    });
  });
});
