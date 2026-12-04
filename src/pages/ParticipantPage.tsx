import { motion, useReducedMotion } from "motion/react";
import { Download, EyeOff, LockKeyhole } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { ParticipantEvent, ParticipantResultContext } from "../../shared/contracts";
import { GiftArtwork } from "../components/GiftArtwork";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { RuleSummary } from "../components/RuleSummary";
import { SiteFooter } from "../components/SiteFooter";
import { ApiError, apiErrorMessage, getParticipantEvent, getParticipantResult, revealParticipant, startParticipantSession } from "../lib/api";
import { downloadParticipantResultImage } from "../lib/result-image";

type ParticipantStep = "choose" | "confirm" | "unwrap" | "result";

export function ParticipantPage() {
  const { eventId = "" } = useParams();
  const reducedMotion = useReducedMotion();
  const [event, setEvent] = useState<ParticipantEvent | null>(null);
  const [resultContext, setResultContext] = useState<ParticipantResultContext | null>(null);
  const [selectedParticipantId, setSelectedParticipantId] = useState<string | null>(null);
  const [step, setStep] = useState<ParticipantStep>("choose");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [showResult, setShowResult] = useState(true);
  const [savingImage, setSavingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void getParticipantEvent(eventId)
      .then((nextEvent) => {
        if (active) {
          setEvent(nextEvent);
          setNotFound(false);
          setError(null);
        }
        if (active && nextEvent.savedParticipantIds.length === 1) {
          const participantId = nextEvent.savedParticipantIds[0];
          setSelectedParticipantId(participantId);
          setStep("result");
          setShowResult(false);
          return getParticipantResult(nextEvent.eventId, participantId)
            .then((savedResult) => {
              if (active) setResultContext(savedResult);
            })
            .catch((caught: unknown) => {
              if (!active) return;
              if (caught instanceof ApiError && caught.status === 404) {
                setEvent((current) => current
                  ? {
                      ...current,
                      savedParticipantIds: current.savedParticipantIds.filter((id) => id !== participantId),
                    }
                  : current);
                setSelectedParticipantId(null);
                setStep("choose");
              } else {
                setError(apiErrorMessage(caught, "Your saved result could not be opened. Tap the gift to try again."));
              }
            });
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          const missing = caught instanceof ApiError && caught.status === 404;
          setNotFound(missing);
          setError(
            missing
              ? null
              : apiErrorMessage(caught, "The bunutan could not be reached. Check your connection and try again."),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId, loadAttempt]);

  const selectedParticipant = useMemo(
    () => event?.participants.find(({ id }) => id === selectedParticipantId) ?? null,
    [event, selectedParticipantId],
  );
  const savedResult = Boolean(
    selectedParticipant && event?.savedParticipantIds.includes(selectedParticipant.id),
  );

  function chooseParticipant(participantId: string) {
    if (!event) return;
    const participant = event.participants.find(({ id }) => id === participantId);
    if (!participant) return;
    const canAccessSavedResult =
      participant.status === "drawn" && event.savedParticipantIds.includes(participant.id);
    if (participant.status === "drawn" && !canAccessSavedResult) return;
    if (participant.status === "pending" && !event.drawOpen) return;
    setSelectedParticipantId(participantId);
    setStep("choose");
    setError(null);
    setResultContext(null);
  }

  async function saveResultImage() {
    if (!resultContext || savingImage) return;
    setSavingImage(true);
    setImageError(null);
    try {
      await downloadParticipantResultImage(resultContext);
    } catch (caught) {
      setImageError(
        caught instanceof Error
          ? caught.message
          : "The image could not be saved. Try taking a screenshot instead.",
      );
    } finally {
      setSavingImage(false);
    }
  }

  async function openSavedResult() {
    if (!event || !selectedParticipant || !savedResult || working) return;
    setWorking(true);
    setError(null);
    try {
      const saved = await getParticipantResult(event.eventId, selectedParticipant.id);
      setResultContext(saved);
      setShowResult(true);
      setStep("result");
    } catch (caught) {
      setError(apiErrorMessage(caught, "Your saved result could not be opened. Try again on this browser."));
      if (caught instanceof ApiError && caught.status === 404) {
        setEvent((current) => current
          ? {
              ...current,
              savedParticipantIds: current.savedParticipantIds.filter((id) => id !== selectedParticipant.id),
            }
          : current);
        setSelectedParticipantId(null);
        setStep("choose");
      }
    } finally {
      setWorking(false);
    }
  }

  async function unwrapGift() {
    if (!event || !selectedParticipant || savedResult || working) return;
    setWorking(true);
    setError(null);
    try {
      await startParticipantSession(event.eventId, selectedParticipant.id);
      const revealed = await revealParticipant(event.eventId, selectedParticipant.id);
      setResultContext(revealed);
      setEvent((current) => current
        ? {
            ...current,
            participants: current.participants.map((participant) =>
              participant.id === selectedParticipant.id
                ? { ...participant, status: "drawn" }
                : participant,
            ),
            savedParticipantIds: current.savedParticipantIds.includes(selectedParticipant.id)
              ? current.savedParticipantIds
              : [...current.savedParticipantIds, selectedParticipant.id],
          }
        : current);
      setShowResult(true);
      setStep("result");
    } catch (caught) {
      setError(apiErrorMessage(caught, "The gift could not be unwrapped. Your assignment is still safe—try again."));
      if (caught instanceof ApiError && (caught.status === 404 || caught.status === 409)) {
        try {
          const refreshed = await getParticipantEvent(event.eventId);
          setEvent(refreshed);
          setSelectedParticipantId(null);
          setResultContext(null);
          setStep("choose");
          setNotFound(false);
          setError("The bunutan changed before your bunot was saved. Please choose your name again.");
        } catch (refreshError) {
          if (refreshError instanceof ApiError && refreshError.status === 404) {
            setNotFound(true);
            setError(null);
          } else {
            setError(apiErrorMessage(refreshError, "The bunutan changed, but we couldn’t refresh it. Please try again."));
          }
        }
      }
    } finally {
      setWorking(false);
    }
  }

  const result = resultContext?.result;
  const invalid = notFound;

  return (
    <div className="app-shell participant-shell">
      <PageHeader />
      <main className="participant-page page-width">
        {loading ? <LoadingState label="Preparing the bunutan" /> : null}

        {!loading && invalid ? (
          <section className="invalid-state" aria-labelledby="invalid-title">
            <div className="invalid-state__seal" aria-hidden="true"><LockKeyhole size={22} /></div>
            <h1 id="invalid-title">This invitation can’t be opened.</h1>
            <p>
              The link may be incorrect, or the host may have deleted the bunutan. Ask the host to check the invitation.
            </p>
            <Link className="button button--secondary" to="/">Back to Bunutan</Link>
          </section>
        ) : null}

        {!loading && !invalid && !event ? (
          <section className="invalid-state" aria-labelledby="retry-title">
            <div className="invalid-state__seal" aria-hidden="true"><LockKeyhole size={22} /></div>
            <h1 id="retry-title">The invitation is still here.</h1>
            <p role="alert">{error ?? "We couldn’t reach the bunutan just now. Check your connection and try again."}</p>
            <button
              className="button button--secondary"
              onClick={() => {
                setLoading(true);
                setError(null);
                setLoadAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              Try again
            </button>
          </section>
        ) : null}

        {!loading && !invalid && event ? (
          <section aria-labelledby="participant-title" className="participant-experience">
            <div className="participant-experience__intro">
              <p className="participant-event-name">{event.eventName}</p>
              <h1 id="participant-title">
                {resultContext ? `Hi, ${resultContext.participantName}.` : `Join ${event.eventName}.`}
              </h1>
              <p>
                {resultContext
                  ? "Your assignment is saved in this browser. You can tuck it away or look again."
                  : "Choose your own name to begin. Your gift recipient is already assigned."}
              </p>
            </div>

            {getRuleCount(event) ? (
              <section aria-labelledby="participant-rules-title" className="participant-rules">
                <h2 id="participant-rules-title">A few notes for your gift</h2>
                <RuleSummary rules={event} />
              </section>
            ) : null}

            {error ? <div className="notice notice--error" role="alert">{error}</div> : null}

            {!resultContext && !(selectedParticipant && savedResult) ? (
              <>
                <section aria-labelledby="participant-list-title" className="participant-roster">
                  <div className="participant-roster__heading">
                    <h2 id="participant-list-title">Choose your name</h2>
                    <span>{event.participants.length} people</span>
                  </div>
                  {!event.drawOpen ? (
                    <p className="participant-closed" role="status">The host has paused new draws. Completed results remain available.</p>
                  ) : null}
                  <ul className="participant-choices">
                    {event.participants.map((participant) => {
                      const hasSavedResult = event.savedParticipantIds.includes(participant.id);
                      const selectable = participant.status === "pending"
                        ? event.drawOpen
                        : hasSavedResult;
                      return (
                        <li key={participant.id}>
                          <button
                            aria-pressed={selectedParticipantId === participant.id}
                            className={`participant-choice${selectedParticipantId === participant.id ? " participant-choice--selected" : ""}`}
                            disabled={!selectable || working}
                            onClick={() => chooseParticipant(participant.id)}
                            type="button"
                          >
                            <span className="participant-choice__name">{participant.name}</span>
                            <span className={`participant-choice__status${participant.status === "drawn" ? " participant-choice__status--drawn" : ""}`}>
                              {hasSavedResult ? "Your saved result" : participant.status === "drawn" ? "Drawn" : "Pending"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {selectedParticipant && step === "choose" ? (
                  <div className="participant-selection" aria-live="polite">
                    {savedResult ? (
                      <>
                        <p>{selectedParticipant.name}, your original result is ready in this browser.</p>
                        <button className="button button--primary button--large" disabled={working} onClick={() => void openSavedResult()} type="button">
                          {working ? "Opening your result…" : "View my saved result"}
                        </button>
                      </>
                    ) : (
                      <>
                        <p>Selected: <strong>{selectedParticipant.name}</strong></p>
                        <button className="button button--primary button--large" onClick={() => setStep("confirm")} type="button">
                          Confirm selection
                        </button>
                      </>
                    )}
                  </div>
                ) : null}

                {selectedParticipant && step === "confirm" ? (
                  <section aria-labelledby="confirm-selection-title" className="participant-confirm">
                    <h2 id="confirm-selection-title">Is this you?</h2>
                    <p>
                      You’re continuing as <strong>{selectedParticipant.name}</strong>. Your recipient is already fixed. Bunutan can’t verify who you are, so please choose only your own name.
                    </p>
                    <div className="participant-confirm__actions">
                      <button className="button button--secondary" onClick={() => setStep("choose")} type="button">Choose another name</button>
                      <button className="button button--primary" onClick={() => setStep("unwrap")} type="button">Yes, this is me</button>
                    </div>
                  </section>
                ) : null}

                {selectedParticipant && step === "unwrap" ? (
                  <motion.button
                    aria-label={`Unwrap the gift for ${selectedParticipant.name}`}
                    className="gift-reveal"
                    disabled={working}
                    onClick={() => void unwrapGift()}
                    type="button"
                    whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                  >
                    <GiftArtwork />
                    <span className="gift-reveal__label">{working ? "Opening your gift…" : "Unwrap to see your recipient"}</span>
                  </motion.button>
                ) : null}
              </>
            ) : null}

            {!resultContext && selectedParticipant && savedResult ? (
              <motion.button
                aria-label="Tap the gift to reveal your saved recipient"
                className="gift-reveal gift-reveal--saved"
                disabled={working}
                onClick={() => void openSavedResult()}
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.98 }}
              >
                <GiftArtwork />
                <span className="gift-reveal__label">
                  {working ? "Opening your saved result…" : "Tap the gift to see your person again"}
                </span>
              </motion.button>
            ) : null}

            {result ? (
              showResult ? (
                <motion.section
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="result-tag"
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
                  transition={{ duration: reducedMotion ? 0 : 0.34, ease: [0.2, 0.75, 0.25, 1] }}
                >
                  <p className="result-tag__label">Your gift goes to</p>
                  <p className="result-tag__name">{result.recipientName}</p>
                  {result.category ? <p className="result-tag__category">A little prompt · {result.category}</p> : null}
                  <p className="result-tag__secret">Keep this one a secret until the event.</p>
                  <button className="quiet-button result-tag__toggle" onClick={() => setShowResult(false)} type="button">
                    <EyeOff aria-hidden="true" size={16} /> Hide result
                  </button>
                </motion.section>
              ) : (
                <motion.button
                  aria-label="Tap the gift to reveal your saved recipient"
                  className="gift-reveal gift-reveal--saved"
                  onClick={() => setShowResult(true)}
                  type="button"
                  whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                >
                  <GiftArtwork />
                  <span className="gift-reveal__label">Tap the gift to see your person again</span>
                </motion.button>
              )
            ) : null}

            {result && showResult ? (
              <div className="result-tag__actions">
                <button
                  className="button button--secondary result-tag__save"
                  disabled={savingImage}
                  onClick={() => void saveResultImage()}
                  type="button"
                >
                  <Download aria-hidden="true" size={17} />
                  {savingImage ? "Saving image…" : "Save result image"}
                </button>
                {imageError ? <p className="result-tag__save-error" role="alert">{imageError}</p> : null}
              </div>
            ) : null}

            {resultContext ? (
              <details className="participant-roster participant-roster--saved">
                <summary>Exchange list · {event.participants.length} people</summary>
                <ul className="participant-choices participant-choices--read-only">
                  {event.participants.map((participant) => (
                    <li className="participant-choice" key={participant.id}>
                      <span className="participant-choice__name">{participant.name}</span>
                      <span className={`participant-choice__status${participant.status === "drawn" ? " participant-choice__status--drawn" : ""}`}>
                        {participant.status === "drawn" ? "Drawn" : "Pending"}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}

            <p className="participant-private-note">
              <LockKeyhole aria-hidden="true" size={15} />
              {resultContext
                ? "Your saved result stays in this browser. Tuck it away or return to the gift anytime."
                : "Choose your own name. Your saved result is available only in this browser."}
            </p>
          </section>
        ) : null}
      </main>
      <SiteFooter>
        <p>One assignment per person. The unwrap reveals the bunot already made.</p>
      </SiteFooter>
    </div>
  );
}

function getRuleCount(event: ParticipantEvent): number {
  return Number(Boolean(event.exchangeDate)) +
    Number(event.budget !== null) +
    Number(event.categoryMode !== "none") +
    Number(Boolean(event.instructions));
}
