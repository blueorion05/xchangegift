import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { ParticipantContext } from "../../shared/contracts";
import { GiftArtwork } from "../components/GiftArtwork";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { RuleSummary } from "../components/RuleSummary";
import { ApiError, apiErrorMessage, lookupParticipant, revealParticipant } from "../lib/api";

const participantTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function ParticipantPage() {
  const token = window.location.hash.slice(1);
  const validToken = participantTokenPattern.test(token);
  const reducedMotion = useReducedMotion();
  const [context, setContext] = useState<ParticipantContext | null>(null);
  const [loading, setLoading] = useState(validToken);
  const [revealing, setRevealing] = useState(false);
  const [showResult, setShowResult] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const invalid = !validToken || notFound;

  useEffect(() => {
    let active = true;
    if (!validToken) {
      return () => {
        active = false;
      };
    }

    async function load() {
      try {
        const result = await lookupParticipant(token);
        if (active) {
          setContext(result);
          setNotFound(false);
          setError(null);
        }
      } catch (caught) {
        if (active) {
          const notFound = caught instanceof ApiError && caught.status === 404;
          setNotFound(notFound);
          setError(
            notFound
              ? null
              : apiErrorMessage(caught, "The exchange could not be reached. Check your connection and try again."),
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [token, validToken, lookupAttempt]);

  async function reveal() {
    if (!context || revealing || !validToken) return;
    setRevealing(true);
    setError(null);
    try {
      setContext(await revealParticipant(token));
      setShowResult(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 404) {
        setNotFound(true);
      } else {
        setError(apiErrorMessage(caught, "The tag couldn’t be opened. Your draw is still safe—try again."));
      }
    } finally {
      setRevealing(false);
    }
  }

  const result = context?.result;

  return (
    <div className="app-shell participant-shell">
      <PageHeader />
      <main className="participant-page page-width">
        {loading ? <LoadingState label="Preparing your private draw" /> : null}

        {!loading && invalid ? (
          <section className="invalid-state" aria-labelledby="invalid-title">
            <div className="invalid-state__seal" aria-hidden="true"><LockKeyhole size={22} /></div>
            <h1 id="invalid-title">This tag can’t be opened.</h1>
            <p>
              This private link may be incorrect, or the host may have deleted the exchange. Ask the host to check the link.
            </p>
            <Link className="button button--secondary" to="/">Back to XchangeGift</Link>
          </section>
        ) : null}

        {!loading && !invalid && !context ? (
          <section className="invalid-state" aria-labelledby="retry-title">
            <div className="invalid-state__seal" aria-hidden="true"><LockKeyhole size={22} /></div>
            <h1 id="retry-title">Your tag is still safe.</h1>
            <p role="alert">{error ?? "We couldn’t reach the exchange just now. Check your connection and try again."}</p>
            <button
              className="button button--secondary"
              onClick={() => {
                setLoading(true);
                setError(null);
                setLookupAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              Try again
            </button>
          </section>
        ) : null}

        {!loading && !invalid && context ? (
          <section aria-labelledby="participant-title" className="participant-experience">
            <div className="participant-experience__intro">
              <p className="participant-event-name">{context.eventName}</p>
              <h1 id="participant-title">Hi, {context.participantName}.</h1>
              <p>Your gift has a person. Open your tag when you’re ready.</p>
            </div>

            {getRuleCount(context) ? (
              <section aria-labelledby="participant-rules-title" className="participant-rules">
                <h2 id="participant-rules-title">A few notes for your gift</h2>
                <RuleSummary rules={context.rules} />
              </section>
            ) : null}

            {error ? <div className="notice notice--error" role="alert">{error}</div> : null}

            {result && showResult ? (
              <AnimatePresence mode="wait">
                <motion.section
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="result-tag"
                  exit={{ opacity: 0, y: 8 }}
                  initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 12 }}
                  key="result"
                  transition={{ duration: reducedMotion ? 0 : 0.34, ease: [0.2, 0.75, 0.25, 1] }}
                >
                  <p className="result-tag__label">Your gift goes to</p>
                  <p className="result-tag__name">{result.recipientName}</p>
                  {result.category ? <p className="result-tag__category">A little prompt · {result.category}</p> : null}
                  <p className="result-tag__secret">Keep this one a secret until the exchange.</p>
                  <button className="quiet-button result-tag__toggle" onClick={() => setShowResult(false)} type="button">
                    <EyeOff aria-hidden="true" size={16} /> Hide result
                  </button>
                </motion.section>
              </AnimatePresence>
            ) : result ? (
              <div className="result-hidden" aria-live="polite">
                <p>Your result is tucked away.</p>
                <button className="button button--secondary" onClick={() => setShowResult(true)} type="button">
                  <Eye aria-hidden="true" size={17} /> Show result again
                </button>
              </div>
            ) : (
              <motion.button
                aria-label={`Reveal your recipient for ${context.eventName}`}
                className="gift-reveal"
                disabled={revealing}
                onClick={() => void reveal()}
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.98 }}
              >
                <GiftArtwork />
                <span className="gift-reveal__label">{revealing ? "Opening your tag…" : "Tap to reveal your recipient"}</span>
              </motion.button>
            )}

            <p className="participant-private-note">
              <LockKeyhole aria-hidden="true" size={15} />
              Your link is your key. Anyone who has it can see your result.
            </p>
          </section>
        ) : null}
      </main>
      <footer className="site-footer page-width">
        <p>One draw, already made. Returning to this link brings back the same result.</p>
      </footer>
    </div>
  );
}

function getRuleCount(context: ParticipantContext): number {
  const rules = context.rules;
  return Number(Boolean(rules.exchangeDate)) +
    Number(rules.budget !== null) +
    Number(rules.categoryMode !== "none") +
    Number(Boolean(rules.instructions));
}
