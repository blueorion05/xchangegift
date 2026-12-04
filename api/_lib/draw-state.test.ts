import { describe, expect, it } from "vitest";
import { createParticipantResult, markParticipantDrawn, type DrawParticipantState } from "./draw-state.js";

const participants: DrawParticipantState[] = [
  { id: "one", name: "Taylor", status: "pending" },
  { id: "two", name: "Taylor (Sam)", status: "pending" },
  { id: "three", name: "Jordan", status: "pending" },
];

describe("markParticipantDrawn", () => {
  it("increments progress once and leaves repeated draws unchanged", () => {
    const first = markParticipantDrawn(participants, 0, "one");
    const repeated = markParticipantDrawn(first.participants, first.drawnCount, "one");

    expect(first.changed).toBe(true);
    expect(first.drawnCount).toBe(1);
    expect(repeated.changed).toBe(false);
    expect(repeated.drawnCount).toBe(1);
    expect(repeated.participants.find(({ id }) => id === "one")?.status).toBe("drawn");
  });
});

describe("createParticipantResult", () => {
  it("returns only the requesting participant's recipient and category", () => {
    expect(
      createParticipantResult(
        participants,
        { one: "two", two: "three", three: "one" },
        { one: "Something handmade" },
        "one",
      ),
    ).toEqual({ recipientName: "Taylor (Sam)", category: "Something handmade" });
  });

  it("rejects missing or self-assignment data", () => {
    expect(() => createParticipantResult(participants, {}, {}, "one")).toThrow();
    expect(() => createParticipantResult(participants, { one: "one" }, {}, "one")).toThrow();
  });
});
