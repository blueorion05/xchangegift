import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ParticipantEvent, ParticipantResultContext } from "../../shared/contracts";
import { AuthProvider } from "../auth/AuthProvider";
import { ApiError, getParticipantEvent, getParticipantResult, revealParticipant, startParticipantSession } from "../lib/api";
import { downloadParticipantResultImage } from "../lib/result-image";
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

vi.mock("../lib/result-image", () => ({
  downloadParticipantResultImage: vi.fn(),
}));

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
    { id: averyId, name: "Jhudiel", status: "pending" },
    { id: jordanId, name: "Faith", status: "pending" },
  ],
  savedParticipantIds: [],
};

const drawnEvent: ParticipantEvent = {
  ...pendingEvent,
  participants: [
    { id: averyId, name: "Jhudiel", status: "drawn" },
    { id: jordanId, name: "Faith", status: "drawn" },
  ],
  savedParticipantIds: [averyId],
};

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
    fireEvent.click(await screen.findByRole("button", { name: /Jhudiel.*Pending/ }));

    fireEvent.click(screen.getByRole("button", { name: "Confirm selection" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose another name" }));

    expect(startParticipantSession).not.toHaveBeenCalled();
    expect(revealParticipant).not.toHaveBeenCalled();
  });

  it("commits only on unwrap and lets participants hide and re-show the saved result", async () => {
    renderParticipantPage();
    fireEvent.click(await screen.findByRole("button", { name: /Jhudiel.*Pending/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm selection" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, this is me" }));

    fireEvent.click(screen.getByRole("button", { name: "Unwrap the gift for Jhudiel" }));

    expect(await screen.findByText("Morgan")).toBeTruthy();
    expect(startParticipantSession).toHaveBeenCalledWith(eventId, averyId);
    expect(revealParticipant).toHaveBeenCalledWith(eventId, averyId);

    fireEvent.click(screen.getByRole("button", { name: /hide result/i }));
    const savedGift = await screen.findByRole("button", { name: "Tap the gift to reveal your saved recipient" });
    await waitFor(() => expect(screen.queryByText("Morgan")).toBeNull());
    fireEvent.click(savedGift);
    expect(screen.getByText("Morgan")).toBeTruthy();
    expect(revealParticipant).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Save result image" }));
    await waitFor(() => expect(downloadParticipantResultImage).toHaveBeenCalledWith(resultContext));
  });

  it("shows a clear error when saving the result image fails", async () => {
    vi.mocked(getParticipantEvent).mockResolvedValue(drawnEvent);
    vi.mocked(downloadParticipantResultImage).mockRejectedValueOnce(new Error("Your result image could not be saved."));
    renderParticipantPage();

    fireEvent.click(await screen.findByRole("button", { name: "Tap the gift to reveal your saved recipient" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save result image" }));

    expect(await screen.findByText("Your result image could not be saved.")).toBeTruthy();
  });

  it("shows a gift box for a saved participant instead of letting them pick another name", async () => {
    vi.mocked(getParticipantEvent).mockResolvedValue(drawnEvent);
    renderParticipantPage();

    fireEvent.click(await screen.findByRole("button", { name: "Tap the gift to reveal your saved recipient" }));

    expect(await screen.findByText("Morgan")).toBeTruthy();
    expect(getParticipantResult).toHaveBeenCalledWith(eventId, averyId);
    expect(revealParticipant).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Faith/ })).toBeNull();
  });

  it("keeps new draws unavailable while the host has paused the bunutan", async () => {
    vi.mocked(getParticipantEvent).mockResolvedValue({ ...pendingEvent, drawOpen: false });
    renderParticipantPage();

    const notice = await screen.findByText(/The host has paused new draws/);
    expect(notice.textContent?.toLowerCase()).toContain("paused new draws");
    expect(screen.getByRole("button", { name: /Jhudiel.*Pending/ }).hasAttribute("disabled")).toBe(true);
  });

  it("refreshes the invitation when a reset invalidates an in-flight bunutan session", async () => {
    vi.mocked(revealParticipant).mockRejectedValueOnce(new ApiError("This exchange is no longer available.", 404));
    renderParticipantPage();

    fireEvent.click(await screen.findByRole("button", { name: /Jhudiel.*Pending/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm selection" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, this is me" }));
    fireEvent.click(screen.getByRole("button", { name: "Unwrap the gift for Jhudiel" }));

    expect(await screen.findByText(/The bunutan changed before your bunot was saved/)).toBeTruthy();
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
      expect(screen.getByRole("button", { name: /Jhudiel.*Pending/ })).toBeTruthy();
    });
  });
});
