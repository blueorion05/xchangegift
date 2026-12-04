import { describe, expect, it } from "vitest";
import { createDerangement, parseCreateEventInput } from "./domain.js";

describe("createDerangement", () => {
  it.each([2, 3, 10, 100])("creates a complete derangement for %i participants", (count) => {
    const participants = Array.from({ length: count }, (_, index) => `participant-${index}`);
    const assignments = createDerangement(participants);
    const recipients = Object.values(assignments);

    expect(Object.keys(assignments).sort()).toEqual([...participants].sort());
    expect(recipients.sort()).toEqual([...participants].sort());
    expect(participants.every((giver) => assignments[giver] !== giver)).toBe(true);
  });

  it("rejects self-assigning permutations before accepting a complete draw", () => {
    const values = [2, 1, 0, 0];
    let index = 0;
    const result = createDerangement(["a", "b", "c"], () => values[index++]);

    expect(result).toEqual({ a: "b", b: "c", c: "a" });
    expect(index).toBe(values.length);
  });

  it("requires unique participant IDs", () => {
    expect(() => createDerangement(["same", "same"])).toThrow(RangeError);
  });
});

describe("parseCreateEventInput", () => {
  it("defaults the currency to PHP and accepts distinguishable display names", () => {
    const event = parseCreateEventInput({
      name: "Family exchange",
      participants: ["Alex (Mom)", "Alex (Dad)"],
    });

    expect(event.currency).toBe("PHP");
    expect(event.participants).toEqual(["Alex (Mom)", "Alex (Dad)"]);
  });

  it("rejects identical display names and invalid category combinations", () => {
    expect(() =>
      parseCreateEventInput({
        name: "Family exchange",
        participants: ["Alex", " alex "],
      }),
    ).toThrow("Check the event details");

    expect(() =>
      parseCreateEventInput({
        name: "Family exchange",
        participants: ["Alex", "Riley"],
        categoryMode: "random",
        categories: ["Something funny"],
      }),
    ).toThrow("Check the event details");
  });
});
