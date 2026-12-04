import { Plus, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { createEventRequestSchema, type CategoryMode, type CreateEventRequest } from "../../shared/contracts";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { PageHeader } from "../components/PageHeader";
import { SiteFooter } from "../components/SiteFooter";
import { useAuth } from "../auth/AuthContext";
import { ApiError, apiErrorMessage, createHostEvent } from "../lib/api";

const currencies = [
  ["PHP", "PHP — Philippine peso"],
  ["USD", "USD — US dollar"],
  ["SGD", "SGD — Singapore dollar"],
  ["AUD", "AUD — Australian dollar"],
  ["CAD", "CAD — Canadian dollar"],
  ["EUR", "EUR — Euro"],
  ["GBP", "GBP — British pound"],
  ["INR", "INR — Indian rupee"],
  ["JPY", "JPY — Japanese yen"],
  ["NZD", "NZD — New Zealand dollar"],
] as const;

function firstValidationErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  return issues.reduce<Record<string, string>>((errors, issue) => {
    const key = issue.path[0] === "participants" ? "participants" : issue.path.join(".");
    errors[key] ??= issue.message;
    return errors;
  }, {});
}

export function CreateEventPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [participants, setParticipants] = useState<string[]>([]);
  const [individualName, setIndividualName] = useState("");
  const [pastedNames, setPastedNames] = useState("");
  const [exchangeDate, setExchangeDate] = useState("");
  const [budget, setBudget] = useState("");
  const [currency, setCurrency] = useState("PHP");
  const [categoryMode, setCategoryMode] = useState<CategoryMode>("none");
  const [sharedCategory, setSharedCategory] = useState("");
  const [categoryList, setCategoryList] = useState("");
  const [instructions, setInstructions] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [requestError, setRequestError] = useState<string | null>(null);
  const [pendingEvent, setPendingEvent] = useState<CreateEventRequest | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  function addParticipant() {
    const value = individualName.trim();
    if (!value) return;
    if (participants.length >= 100) {
      setErrors((current) => ({ ...current, participants: "An exchange can have up to 100 participants." }));
      return;
    }
    setParticipants((current) => [...current, value]);
    setIndividualName("");
    setErrors((current) => ({ ...current, participants: "" }));
  }

  function addPastedNames() {
    const names = pastedNames.split(/\r\n|\n|\r/).map((value) => value.trim()).filter(Boolean);
    if (!names.length) return;
    if (participants.length + names.length > 100) {
      setErrors((current) => ({ ...current, participants: "An exchange can have up to 100 participants." }));
      return;
    }
    setParticipants((current) => [...current, ...names]);
    setPastedNames("");
    setErrors((current) => ({ ...current, participants: "" }));
  }

  function removeParticipant(index: number) {
    setParticipants((current) => current.filter((_, currentIndex) => currentIndex !== index));
    setErrors((current) => ({ ...current, participants: "" }));
  }

  function reviewEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrors({});
    setRequestError(null);
    const categories = categoryList.split(/\r\n|\n|\r/).map((value) => value.trim()).filter(Boolean);
    const payload = {
      name,
      participants,
      ...(exchangeDate ? { exchangeDate } : {}),
      ...(budget.trim() ? { budget: Number(budget) } : {}),
      currency,
      categoryMode,
      ...(categoryMode === "shared" ? { sharedCategory } : {}),
      ...(categoryMode === "random" ? { categories } : {}),
      ...(instructions.trim() ? { instructions } : {}),
    };
    const result = createEventRequestSchema.safeParse(payload);
    if (!result.success) {
      const validationErrors = firstValidationErrors(result.error.issues);
      setErrors(validationErrors);
      setRequestError("A few details need your attention before the bunot can be made.");
      return;
    }

    setPendingEvent(result.data);
    setConfirmOpen(true);
  }

  async function finalizeEvent() {
    if (!pendingEvent || !user) return;
    setBusy(true);
    setRequestError(null);
    try {
      const idToken = await user.getIdToken();
      const created = await createHostEvent(pendingEvent, idToken);
      navigate(`/host/events/${created.eventId}`);
    } catch (error) {
      setConfirmOpen(false);
      if (error instanceof ApiError && error.fieldErrors) {
        setErrors(error.fieldErrors);
      }
      setRequestError(apiErrorMessage(error, "The bunutan could not be saved. Your bunot was not created."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app-shell">
      <PageHeader />
      <main className="workspace page-width">
        <div className="workspace__heading">
          <div>
            <h1>Set the table.</h1>
            <p>Add the people and any little rules for your bunutan.</p>
          </div>
          <p className="handwritten-note">You can join too—just add your own name.</p>
        </div>

        {requestError ? <div className="notice notice--error" role="alert">{requestError}</div> : null}

        <form className="event-form" onSubmit={reviewEvent}>
          <section aria-labelledby="event-details-title" className="form-section">
            <div className="form-section__heading">
              <h2 id="event-details-title">The bunutan</h2>
              <p>Start with the details everyone needs.</p>
            </div>
            <label className="field">
              <span>Event name <span aria-hidden="true">*</span></span>
              <input
                aria-describedby={errors.name ? "event-name-error" : undefined}
                aria-invalid={Boolean(errors.name)}
                autoComplete="off"
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
              {errors.name ? <small className="field-error" id="event-name-error">{errors.name}</small> : null}
            </label>

            <div className="form-grid form-grid--three">
              <label className="field">
                <span>Exchange date <span className="optional-label">Optional</span></span>
                <input
                  aria-describedby={errors.exchangeDate ? "exchange-date-error" : undefined}
                  aria-invalid={Boolean(errors.exchangeDate)}
                  onChange={(event) => setExchangeDate(event.target.value)}
                  type="date"
                  value={exchangeDate}
                />
                {errors.exchangeDate ? <small className="field-error" id="exchange-date-error">{errors.exchangeDate}</small> : null}
              </label>
              <label className="field">
                <span>Gift budget <span className="optional-label">Optional</span></span>
                <div className="field-with-prefix">
                  <select
                    aria-label="Currency"
                    onChange={(event) => setCurrency(event.target.value)}
                    value={currency}
                  >
                    {currencies.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                  </select>
                  <input
                    aria-label="Gift budget amount"
                    aria-describedby={errors.budget ? "budget-error" : undefined}
                    aria-invalid={Boolean(errors.budget)}
                    inputMode="decimal"
                    min="0"
                    max="1000000"
                    onChange={(event) => setBudget(event.target.value)}
                    placeholder="e.g. 500"
                    step="0.01"
                    type="number"
                    value={budget}
                  />
                </div>
                {errors.budget ? <small className="field-error" id="budget-error">{errors.budget}</small> : null}
              </label>
              <label className="field">
                <span>Gift category <span className="optional-label">Optional</span></span>
                <select
                  onChange={(event) => setCategoryMode(event.target.value as CategoryMode)}
                  value={categoryMode}
                >
                  <option value="none">No category</option>
                  <option value="shared">One for everyone</option>
                  <option value="random">Random for each giver</option>
                </select>
              </label>
            </div>

            {categoryMode === "shared" ? (
              <label className="field field--short">
                <span>Category for everyone</span>
                <input
                  aria-describedby={errors.sharedCategory ? "shared-category-error" : undefined}
                  aria-invalid={Boolean(errors.sharedCategory)}
                  maxLength={80}
                  onChange={(event) => setSharedCategory(event.target.value)}
                  placeholder="Something handmade"
                  value={sharedCategory}
                />
                {errors.sharedCategory ? <small className="field-error" id="shared-category-error">{errors.sharedCategory}</small> : null}
              </label>
            ) : null}

            {categoryMode === "random" ? (
              <label className="field field--short">
                <span>Categories <span className="optional-label">Add at least two</span></span>
                <textarea
                  aria-describedby={errors.categories ? "categories-error" : undefined}
                  aria-invalid={Boolean(errors.categories)}
                  maxLength={1800}
                  onChange={(event) => setCategoryList(event.target.value)}
                  placeholder={"Something useful\nSomething funny\nSomething handmade"}
                  rows={4}
                  value={categoryList}
                />
                {errors.categories ? <small className="field-error" id="categories-error">{errors.categories}</small> : null}
              </label>
            ) : null}

            <label className="field">
              <span>Extra instructions <span className="optional-label">Optional</span></span>
              <textarea
                maxLength={1200}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder="Anything else your group should know?"
                rows={3}
                value={instructions}
              />
            </label>
          </section>

          <section aria-labelledby="participants-title" className="form-section">
            <div className="form-section__heading">
              <h2 id="participants-title">Who’s in?</h2>
              <p>At least two people, up to 100. Names stay off the public web.</p>
            </div>

            <div className="participant-add-row">
              <label className="field">
                <span>Add one person</span>
                <input
                  aria-describedby={errors.participants ? "participants-error participants-help" : "participants-help"}
                  aria-invalid={Boolean(errors.participants)}
                  maxLength={60}
                  onChange={(event) => setIndividualName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addParticipant();
                    }
                  }}
                  placeholder="Name they’ll recognize"
                  value={individualName}
                />
              </label>
              <button className="button button--secondary participant-add-row__button" onClick={addParticipant} type="button">
                <Plus aria-hidden="true" size={17} />
                <span>Add person</span>
              </button>
            </div>

            <div className="participant-add-row">
              <label className="field">
                <span>Or paste a list</span>
                <textarea
                  aria-describedby={errors.participants ? "participants-error participants-help" : "participants-help"}
                  aria-invalid={Boolean(errors.participants)}
                  maxLength={6200}
                  onChange={(event) => setPastedNames(event.target.value)}
                  placeholder={"One name per line\nJhudiel\nFaith\nJai"}
                  rows={3}
                  value={pastedNames}
                />
              </label>
              <button className="button button--secondary participant-add-row__button" disabled={!pastedNames.trim()} onClick={addPastedNames} type="button">
                <Plus aria-hidden="true" size={17} />
                <span>Add multiple people</span>
              </button>
            </div>

            {errors.participants ? <p className="field-error" id="participants-error" role="alert">{errors.participants}</p> : null}
            {participants.length ? (
              <ul aria-label="Participants to include" className="participant-chips">
                {participants.map((participant, index) => (
                  <li className="participant-chip" key={`${index}-${participant}`}>
                    <span>{participant}</span>
                    <button
                      aria-label={`Remove ${participant}`}
                      onClick={() => removeParticipant(index)}
                      type="button"
                    >
                      <X aria-hidden="true" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-inline">Your guest list will appear here.</p>
            )}
            <p className="field-help" id="participants-help">If two guests share a name, add a detail so each person can tell their name apart. You’re not added automatically.</p>
          </section>

          <div className="form-submit">
            <p className="form-submit__privacy">Everyone uses one invitation. Ask each person to select only their own name.</p>
            <button className="button button--primary button--large" disabled={busy} type="submit">
              Review the bunutan <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>

        <ConfirmDialog
          busy={busy}
          confirmLabel="Generate secure bunutan"
          description={`You’re creating “${pendingEvent?.name ?? "this exchange"}” with ${pendingEvent?.participants.length ?? 0} participants. Every recipient will be assigned before anyone draws. Share one invitation link with the group; list changes later require a confirmed full reset.`}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => void finalizeEvent()}
          open={confirmOpen}
          title="Ready to make the bunutan?"
        />
      </main>
      <SiteFooter>
        <p>One name each way. No one draws themselves.</p>
      </SiteFooter>
    </div>
  );
}
