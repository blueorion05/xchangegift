import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { AuthContextValue } from "../auth/AuthContext";
import { AuthContext } from "../auth/AuthContext";
import { CreateEventPage } from "./CreateEventPage";

const authValue: AuthContextValue = {
  user: null,
  loading: false,
  configured: true,
  authError: null,
  signIn: async () => Promise.resolve(),
  signUp: async () => Promise.resolve(),
  sendResetLink: async () => Promise.resolve(),
  signOutHost: async () => Promise.resolve(),
};

function renderCreateEventPage() {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter>
        <CreateEventPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe("CreateEventPage", () => {
  it("uses matching controls and layout for single and bulk participant entry", () => {
    renderCreateEventPage();

    expect(screen.getByText("app made with love by ProjectOrion")).toBeTruthy();

    const addPersonButton = screen.getByRole("button", { name: "Add person" });
    const addMultipleButton = screen.getByRole("button", { name: "Add multiple people" });

    expect(addPersonButton.className).toBe(addMultipleButton.className);
    const singleEntryRow = screen.getByLabelText("Add one person").closest(".participant-add-row");
    const multipleEntryRow = screen.getByLabelText("Or paste a list").closest(".participant-add-row");
    expect(singleEntryRow?.className).toBe(multipleEntryRow?.className);
    expect(addMultipleButton.getAttribute("disabled")).not.toBeNull();

    fireEvent.change(screen.getByLabelText("Add one person"), { target: { value: "Jhudiel" } });
    fireEvent.click(addPersonButton);
    fireEvent.change(screen.getByLabelText("Or paste a list"), { target: { value: "Faith\nSam" } });
    expect(addMultipleButton.getAttribute("disabled")).toBeNull();
    fireEvent.click(addMultipleButton);

    const participants = screen.getByRole("list", { name: "Participants to include" });
    expect(participants.textContent).toContain("Jhudiel");
    expect(participants.textContent).toContain("Faith");
    expect(participants.textContent).toContain("Sam");
  });
});
