import { ArrowLeft, Copy, MoreHorizontal, Share2 } from "lucide-react";
import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { HostEvent, HostParticipant } from "../../shared/contracts";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  EventDetailsDialog,
  ParticipantNameDialog,
  ResetDrawsDialog,
} from "../components/HostManagementDialogs";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { RuleSummary } from "../components/RuleSummary";
import { SiteFooter } from "../components/SiteFooter";
import { useAuth } from "../auth/AuthContext";
import {
  apiErrorMessage,
  deleteHostEvent,
  getEventInvitation,
  getHostEvent,
  resetHostEvent,
  setHostEventDrawOpen,
  undoHostParticipantDraw,
  updateHostEvent,
  updateHostParticipantName,
} from "../lib/api";
import { formatBudget, formatExchangeDate } from "../lib/format";

function isShareCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function closeContextMenu(event: MouseEvent<HTMLButtonElement>) {
  event.currentTarget.closest("details")?.removeAttribute("open");
}

export function HostDashboardPage() {
  const { eventId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [event, setEvent] = useState<HostEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [mutating, setMutating] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [manualInvite, setManualInvite] = useState<string | null>(null);
  const [editDetailsOpen, setEditDetailsOpen] = useState(false);
  const [editParticipant, setEditParticipant] = useState<HostParticipant | null>(null);
  const [undoParticipant, setUndoParticipant] = useState<HostParticipant | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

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

  async function updateEvent(
    operation: (idToken: string) => Promise<HostEvent>,
    successMessage: string,
  ): Promise<boolean> {
    if (!user) return false;
    setMutating(true);
    setPageError(null);
    setNotice(null);
    try {
      const updated = await operation(await user.getIdToken());
      setEvent(updated);
      setNotice(successMessage);
      return true;
    } catch (caught) {
      setPageError(apiErrorMessage(caught, "The bunutan could not be updated. Try again."));
      return false;
    } finally {
      setMutating(false);
    }
  }

  async function copyText(value: string, successMessage: string) {
    try {
      await navigator.clipboard.writeText(value);
      setManualInvite(null);
      setNotice(successMessage);
    } catch {
      setManualInvite(value);
      setNotice("Clipboard access is unavailable here. Select and copy the invitation below.");
    }
  }

  async function getInviteLink(): Promise<string> {
    if (!user || !event) throw new Error("Sign in again to share this exchange.");
    const result = await getEventInvitation(event.id, await user.getIdToken());
    return result.inviteLink;
  }

  async function copyInvitation() {
    setSharing(true);
    setPageError(null);
    setNotice(null);
    try {
      await copyText(await getInviteLink(), "Invitation link copied. Share it with the group.");
    } catch (caught) {
      setPageError(apiErrorMessage(caught, "The invitation link could not be loaded."));
    } finally {
      setSharing(false);
    }
  }

  async function shareInvitation() {
    if (!event) return;
    setSharing(true);
    setPageError(null);
    setNotice(null);
    try {
      const inviteLink = await getInviteLink();
      const invitation = `Join ${event.name} on Bunutan. Open the link, choose your own name, and unwrap to see your recipient. Keep it a secret.`;
      if (navigator.share) {
        try {
          await navigator.share({
            title: `${event.name} · Bunutan`,
            text: invitation,
            url: inviteLink,
          });
          setNotice("Invitation shared.");
        } catch (caught) {
          if (isShareCancelled(caught)) return;
          await copyText(`${invitation}\n${inviteLink}`, "Share message copied. Paste it into your group chat.");
        }
      } else {
        await copyText(`${invitation}\n${inviteLink}`, "Share message copied. Paste it into your group chat.");
      }
    } catch (caught) {
      setPageError(apiErrorMessage(caught, "The invitation could not be shared."));
    } finally {
      setSharing(false);
    }
  }

  async function saveEventDetails(update: {
    name: string;
    exchangeDate: string | null;
    budget: number | null;
    instructions: string | null;
  }) {
    if (!event) return;
    const saved = await updateEvent(
      (idToken) => updateHostEvent(event.id, update, idToken),
      "Exchange details saved. Existing assignments and categories are unchanged.",
    );
    if (saved) setEditDetailsOpen(false);
  }

  async function saveParticipantName(name: string) {
    if (!event || !editParticipant) return;
    const saved = await updateEvent(
      (idToken) => updateHostParticipantName(event.id, editParticipant.id, name, idToken),
      "Participant name updated. Their ID and assignment are unchanged.",
    );
    if (saved) setEditParticipant(null);
  }

  async function undoDraw() {
    if (!event || !undoParticipant) return;
    const undone = await updateEvent(
      (idToken) => undoHostParticipantDraw(event.id, undoParticipant.id, idToken),
      `${undoParticipant.name} is Pending again. Their original recipient is preserved and old sessions are revoked.`,
    );
    if (undone) setUndoParticipant(null);
  }

  async function resetDraws(participants: Array<{ id: string | null; name: string }>) {
    if (!event) return;
    const reset = await updateEvent(
      (idToken) => resetHostEvent(event.id, participants, idToken),
      "All assignments were replaced and every participant is Pending. The invitation link is unchanged.",
    );
    if (reset) setResetOpen(false);
  }

  async function toggleDraw() {
    if (!event) return;
    const nextOpen = !event.drawOpen;
    const changed = await updateEvent(
      (idToken) => setHostEventDrawOpen(event.id, nextOpen, idToken),
      nextOpen ? "New draws are open again." : "New draws are paused. Completed results remain available.",
    );
    if (changed) document.querySelectorAll(".context-menu[open]").forEach((menu) => menu.removeAttribute("open"));
  }

  async function removeEvent() {
    if (!user || !event) return;
    setMutating(true);
    setPageError(null);
    try {
      await deleteHostEvent(event.id, await user.getIdToken());
      navigate("/host/events", { replace: true });
    } catch (caught) {
      setConfirmDelete(false);
      setPageError(apiErrorMessage(caught, "The bunutan could not be deleted. Try again."));
    } finally {
      setMutating(false);
    }
  }

  return (
    <div className="app-shell">
      <PageHeader />
      <main className="workspace page-width">
        <Link className="back-link" to="/host/events">
          <ArrowLeft aria-hidden="true" size={16} /> All bunutan
        </Link>

        {loading ? <LoadingState label="Opening your bunutan" /> : null}
        {pageError ? (
          <div className="notice notice--error" role="alert">
            <span>{pageError}</span>
            <button className="text-button" onClick={() => void retryLoadingEvent()} type="button">Try again</button>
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
                  <span className={`event-draw-state${event.drawOpen ? "" : " event-draw-state--closed"}`}>
                    {event.drawOpen ? "Bunutan open" : "Draw paused"}
                  </span>
                </p>
              </div>
              <div className="event-heading__actions">
                <button className="button button--small button--secondary" disabled={sharing} onClick={() => void copyInvitation()} type="button">
                  <Copy aria-hidden="true" size={15} />
                  <span>{sharing ? "Loading…" : "Copy link"}</span>
                </button>
                <button className="button button--small button--share" disabled={sharing} onClick={() => void shareInvitation()} type="button">
                  <Share2 aria-hidden="true" size={15} />
                  <span>Share</span>
                </button>
                <details className="context-menu">
                  <summary aria-label="More exchange actions" title="More exchange actions">
                    <MoreHorizontal aria-hidden="true" size={19} />
                  </summary>
                  <div className="context-menu__items">
                    <button onClick={(clickEvent) => { closeContextMenu(clickEvent); setEditDetailsOpen(true); }} type="button">Edit details</button>
                    <button onClick={(clickEvent) => { closeContextMenu(clickEvent); setResetOpen(true); }} type="button">Reset draws & edit list</button>
                    <button disabled={mutating} onClick={() => void toggleDraw()} type="button">
                      {event.drawOpen ? "Pause new draws" : "Reopen new draws"}
                    </button>
                    <button className="context-menu__danger" onClick={(clickEvent) => { closeContextMenu(clickEvent); setConfirmDelete(true); }} type="button">Delete exchange</button>
                  </div>
                </details>
              </div>
            </div>

            {notice ? <p className="share-notice" aria-live="polite" role="status">{notice}</p> : null}
            {manualInvite ? (
              <label className="field manual-link">
                <span>Copy this invitation</span>
                <textarea autoFocus onFocus={(inputEvent) => inputEvent.currentTarget.select()} readOnly rows={3} value={manualInvite} />
              </label>
            ) : null}

            <section aria-labelledby="progress-title" className="progress-section">
              <div className="progress-section__label">
                <h2 id="progress-title">Bunutan progress</h2>
                <p>{event.drawnCount} of {event.participantCount} have drawn</p>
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
                  <p>One invitation for everyone. Each person chooses their own name.</p>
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
                    <details className="context-menu context-menu--row">
                      <summary aria-label={`Actions for ${participant.name}`} title={`Actions for ${participant.name}`}>
                        <MoreHorizontal aria-hidden="true" size={19} />
                      </summary>
                      <div className="context-menu__items">
                        <button onClick={(clickEvent) => { closeContextMenu(clickEvent); setEditParticipant(participant); }} type="button">Edit name</button>
                        {participant.status === "drawn" ? (
                          <button onClick={(clickEvent) => { closeContextMenu(clickEvent); setUndoParticipant(participant); }} type="button">Undo bunot</button>
                        ) : null}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="rules-title" className="event-rules">
              <h2 id="rules-title">Gift rules</h2>
              <RuleSummary rules={event} />
            </section>

            <p className="privacy-callout">
              <Share2 aria-hidden="true" size={16} />
              <span>The invitation shows the names and bunot status. Participants choose their own name; the app can’t verify identity. Recipient assignments are never shown to you.</span>
            </p>
          </>
        ) : null}
      </main>
      <SiteFooter>
        <p>Share one invitation with the group. Participants keep their results in their own browser.</p>
      </SiteFooter>

      <EventDetailsDialog
        busy={mutating}
        event={event}
        key={`${event?.id ?? "event"}-${editDetailsOpen}`}
        onClose={() => setEditDetailsOpen(false)}
        onSave={(update) => void saveEventDetails(update)}
        open={editDetailsOpen}
      />
      <ParticipantNameDialog
        busy={mutating}
        key={`${editParticipant?.id ?? "participant"}-${Boolean(editParticipant)}`}
        onClose={() => setEditParticipant(null)}
        onSave={(name) => void saveParticipantName(name)}
        open={Boolean(editParticipant)}
        participantName={editParticipant?.name ?? ""}
      />
      <ResetDrawsDialog
        busy={mutating}
        event={event}
        key={`${event?.id ?? "event"}-${resetOpen}`}
        onClose={() => setResetOpen(false)}
        onReset={(participants) => void resetDraws(participants)}
        open={resetOpen}
      />
      <ConfirmDialog
        busy={mutating}
        confirmLabel="Undo bunot"
        destructive
        description={`Undo ${undoParticipant?.name ?? "this participant"}’s bunot? They will return to Pending and all previous browser sessions for this participant will be revoked. Their original recipient and gift category will stay assigned.`}
        onClose={() => setUndoParticipant(null)}
        onConfirm={() => void undoDraw()}
        open={Boolean(undoParticipant)}
        title="Undo this bunot?"
      />
      <ConfirmDialog
        busy={mutating}
        confirmLabel="Delete exchange"
        destructive
        description={`“${event?.name ?? "This exchange"}” and its assignments will be deleted permanently. This cannot be undone.`}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void removeEvent()}
        open={confirmDelete}
        title="Delete this exchange?"
      />
    </div>
  );
}
