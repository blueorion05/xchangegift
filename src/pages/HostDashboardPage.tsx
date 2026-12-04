import { ArrowLeft, Copy, ExternalLink, Share2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { HostEvent, HostParticipant } from "../../shared/contracts";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { RuleSummary } from "../components/RuleSummary";
import { useAuth } from "../auth/AuthContext";
import { apiErrorMessage, deleteHostEvent, getHostEvent, getParticipantLink } from "../lib/api";
import { formatBudget, formatExchangeDate } from "../lib/format";

function isShareCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function HostDashboardPage() {
  const { eventId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [event, setEvent] = useState<HostEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const [activeParticipant, setActiveParticipant] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchEvent = useCallback(async () => {
    if (!user || !eventId) throw new Error("This exchange isn’t available.");
    return getHostEvent(eventId, await user.getIdToken());
  }, [eventId, user]);

  useEffect(() => {
    let active = true;
    void fetchEvent()
      .then((nextEvent) => {
        if (active) {
          setEvent(nextEvent);
          setPageError(null);
        }
      })
      .catch((caught: unknown) => {
        if (active) setPageError(apiErrorMessage(caught, "This exchange could not be loaded. Try again."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchEvent]);

  async function retryLoadingEvent() {
    setPageError(null);
    setLoading(true);
    try {
      setEvent(await fetchEvent());
    } catch (caught) {
      setPageError(apiErrorMessage(caught, "This exchange could not be loaded. Try again."));
    } finally {
      setLoading(false);
    }
  }

  async function fetchLink(participant: HostParticipant): Promise<string> {
    if (!user || !event) throw new Error("Sign in again to share this exchange.");
    const result = await getParticipantLink(event.id, participant.id, await user.getIdToken());
    return result.drawLink;
  }

  async function copyText(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      setManualLink(null);
      setNotice(successMessage);
    } catch {
      setManualLink(value);
      setNotice("Clipboard access is unavailable here. Select and copy the link below.");
    }
  }

  async function copyParticipantLink(participant: HostParticipant) {
    setActiveParticipant(participant.id);
    setNotice(null);
    setManualLink(null);
    try {
      const link = await fetchLink(participant);
      await copyText(link, `Private link copied for ${participant.name}.`);
    } catch (caught) {
      setNotice(apiErrorMessage(caught, "This participant link could not be loaded."));
    } finally {
      setActiveParticipant(null);
    }
  }

  async function shareParticipant(participant: HostParticipant) {
    if (!event) return;
    setActiveParticipant(participant.id);
    setNotice(null);
    setManualLink(null);
    try {
      const link = await fetchLink(participant);
      const invitation = `Hi ${participant.name}! The ${event.name} gift exchange is ready. Open your private link to see who you’ll be giving to, and keep the result a secret.`;
      if (navigator.share) {
        try {
          await navigator.share({ title: `${event.name} · XchangeGift`, text: invitation, url: link });
          setNotice(`Share sheet opened for ${participant.name}.`);
        } catch (caught) {
          if (isShareCancelled(caught)) return;
          await copyText(`${invitation}\n${link}`, "Share message copied. Paste it into your group chat.");
        }
      } else {
        await copyText(`${invitation}\n${link}`, "Share message copied. Paste it into your group chat.");
      }
    } catch (caught) {
      setNotice(apiErrorMessage(caught, "This participant link could not be shared."));
    } finally {
      setActiveParticipant(null);
    }
  }

  async function removeEvent() {
    if (!user || !event) return;
    setDeleting(true);
    setPageError(null);
    try {
      await deleteHostEvent(event.id, await user.getIdToken());
      navigate("/host/events", { replace: true });
    } catch (caught) {
      setConfirmDelete(false);
      setPageError(apiErrorMessage(caught, "The exchange could not be deleted. Try again."));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="app-shell">
      <PageHeader />
      <main className="workspace page-width">
        <Link className="back-link" to="/host/events">
          <ArrowLeft aria-hidden="true" size={16} /> All exchanges
        </Link>

        {loading ? <LoadingState label="Opening your exchange" /> : null}
        {pageError ? (
          <div className="notice notice--error" role="alert">
            <span>{pageError}</span>
            <button
              className="text-button"
              onClick={() => void retryLoadingEvent()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : null}

        {!loading && event ? (
          <>
            <div className="event-heading">
              <div>
                <h1>{event.name}</h1>
                <p className="event-heading__details">
                  {event.exchangeDate ? <span>{formatExchangeDate(event.exchangeDate)}</span> : null}
                  {event.budget !== null ? <span>{formatBudget(event.budget, event.currency)} per gift</span> : null}
                  <span>{event.participantCount} {event.participantCount === 1 ? "person" : "people"}</span>
                </p>
              </div>
              <button className="quiet-button quiet-button--danger" onClick={() => setConfirmDelete(true)} type="button">
                <Trash2 aria-hidden="true" size={16} />
                <span>Delete exchange</span>
              </button>
            </div>

            <section aria-labelledby="progress-title" className="progress-section">
              <div className="progress-section__label">
                <h2 id="progress-title">Draw progress</h2>
                <p>{event.drawnCount} of {event.participantCount} have opened their link</p>
              </div>
              <div
                aria-label={`${event.drawnCount} of ${event.participantCount} draws completed`}
                aria-valuemax={event.participantCount}
                aria-valuemin={0}
                aria-valuenow={event.drawnCount}
                className="progress-track"
                role="progressbar"
              >
                <span style={{ width: `${Math.min(100, (event.drawnCount / event.participantCount) * 100)}%` }} />
              </div>
            </section>

            <section aria-labelledby="guest-list-title" className="guest-section">
              <div className="guest-section__heading">
                <div>
                  <h2 id="guest-list-title">The guest list</h2>
                  <p>Share one private link with each person.</p>
                </div>
                <span className="guest-section__count">{event.participants.length} names</span>
              </div>
              <ul className="guest-list">
                {event.participants.map((participant) => (
                  <li className="guest-row" key={participant.id}>
                    <span className={`guest-row__status${participant.status === "drawn" ? " guest-row__status--drawn" : ""}`}>
                      <span aria-hidden="true" />
                      {participant.status === "drawn" ? "Drawn" : "Pending"}
                    </span>
                    <span className="guest-row__name">{participant.name}</span>
                    <div className="guest-row__actions">
                      <button
                        aria-label={`Copy private link for ${participant.name}`}
                        className="button button--small button--secondary"
                        disabled={activeParticipant === participant.id}
                        onClick={() => void copyParticipantLink(participant)}
                        type="button"
                      >
                        <Copy aria-hidden="true" size={15} />
                        <span>{activeParticipant === participant.id ? "Loading…" : "Copy link"}</span>
                      </button>
                      <button
                        aria-label={`Share private link for ${participant.name}`}
                        className="button button--small button--share"
                        disabled={activeParticipant === participant.id}
                        onClick={() => void shareParticipant(participant)}
                        type="button"
                      >
                        <Share2 aria-hidden="true" size={15} />
                        <span>Share</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              {notice ? <p className="share-notice" aria-live="polite" role="status">{notice}</p> : null}
              {manualLink ? (
                <label className="field manual-link">
                  <span>Copy this private link</span>
                  <textarea autoFocus onFocus={(event) => event.currentTarget.select()} readOnly rows={2} value={manualLink} />
                </label>
              ) : null}
            </section>

            <section aria-labelledby="rules-title" className="event-rules">
              <h2 id="rules-title">Gift rules</h2>
              <RuleSummary rules={event} />
            </section>

            <p className="privacy-callout">
              <ExternalLink aria-hidden="true" size={16} />
              <span>Each private link acts as an access key. Anyone who obtains a participant’s link can see that person’s result. Recipient assignments are not shown here.</span>
            </p>
          </>
        ) : null}
      </main>
      <footer className="site-footer page-width">
        <p>Share thoughtfully. The draw is fixed once the exchange is created.</p>
      </footer>

      <ConfirmDialog
        busy={deleting}
        confirmLabel="Delete exchange"
        destructive
        description={`“${event?.name ?? "This exchange"}” and its private links will be deleted permanently. This cannot be undone.`}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void removeEvent()}
        open={confirmDelete}
        title="Delete this exchange?"
      />
    </div>
  );
}
