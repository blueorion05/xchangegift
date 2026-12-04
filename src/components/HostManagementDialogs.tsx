import { useEffect, useRef, useState, type FormEvent } from "react";
import { resetEventSchema, type HostEvent } from "../../shared/contracts";
import type { z } from "zod";

type ResetParticipants = z.infer<typeof resetEventSchema>["participants"];

function useModalDialog(open: boolean, busy: boolean, onClose: () => void) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return {
    dialogRef,
    handleCancel: (event: React.SyntheticEvent<HTMLDialogElement>) => {
      if (busy) event.preventDefault();
      else onClose();
    },
    handleClose: () => {
      if (open && !busy) onClose();
    },
  };
}

interface DialogProps {
  open: boolean;
  busy: boolean;
  onClose: () => void;
}

interface EventDetailsDialogProps extends DialogProps {
  event: HostEvent | null;
  onSave: (update: {
    name: string;
    exchangeDate: string | null;
    budget: number | null;
    instructions: string | null;
  }) => void;
}

export function EventDetailsDialog({ event, open, busy, onClose, onSave }: EventDetailsDialogProps) {
  const [name, setName] = useState(() => event?.name ?? "");
  const [exchangeDate, setExchangeDate] = useState(() => event?.exchangeDate ?? "");
  const [budget, setBudget] = useState(() => event?.budget === null || event?.budget === undefined ? "" : String(event.budget));
  const [instructions, setInstructions] = useState(() => event?.instructions ?? "");
  const dialog = useModalDialog(open, busy, onClose);

  function submit(eventObject: FormEvent<HTMLFormElement>) {
    eventObject.preventDefault();
    onSave({
      name: name.trim(),
      exchangeDate: exchangeDate || null,
      budget: budget.trim() ? Number(budget) : null,
      instructions: instructions.trim() || null,
    });
  }

  return (
    <dialog
      aria-describedby="event-details-description"
      aria-labelledby="event-details-title"
      className="confirm-dialog management-dialog"
      onCancel={dialog.handleCancel}
      onClose={dialog.handleClose}
      ref={dialog.dialogRef}
    >
      <form onSubmit={submit}>
        <h2 id="event-details-title">Edit exchange details</h2>
        <p id="event-details-description">Gift categories and assigned recipients stay as they are.</p>
        <label className="field">
          <span>Event name</span>
          <input autoComplete="off" maxLength={80} onChange={(e) => setName(e.target.value)} required value={name} />
        </label>
        <div className="management-dialog__fields">
          <label className="field">
            <span>Exchange date</span>
            <input onChange={(e) => setExchangeDate(e.target.value)} type="date" value={exchangeDate} />
          </label>
          <label className="field">
            <span>Gift budget · {event?.currency ?? "PHP"}</span>
            <input
              inputMode="decimal"
              max="1000000"
              min="0"
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Optional"
              step="0.01"
              type="number"
              value={budget}
            />
          </label>
        </div>
        <label className="field">
          <span>General instructions</span>
          <textarea maxLength={1200} onChange={(e) => setInstructions(e.target.value)} rows={3} value={instructions} />
        </label>
        <div className="confirm-dialog__actions">
          <button className="button button--secondary" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="button button--primary" disabled={busy || !name.trim()} type="submit">
            {busy ? "Saving…" : "Save details"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

interface ParticipantNameDialogProps extends DialogProps {
  participantName: string;
  onSave: (name: string) => void;
}

export function ParticipantNameDialog({
  open,
  busy,
  participantName,
  onClose,
  onSave,
}: ParticipantNameDialogProps) {
  const [name, setName] = useState(participantName);
  const dialog = useModalDialog(open, busy, onClose);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(name.trim());
  }

  return (
    <dialog
      aria-describedby="participant-name-description"
      aria-labelledby="participant-name-title"
      className="confirm-dialog management-dialog"
      onCancel={dialog.handleCancel}
      onClose={dialog.handleClose}
      ref={dialog.dialogRef}
    >
      <form onSubmit={submit}>
        <h2 id="participant-name-title">Correct a name</h2>
        <p id="participant-name-description">This only changes the display name. The participant ID and all assignments stay the same.</p>
        <label className="field">
          <span>Participant name</span>
          <input autoComplete="off" autoFocus maxLength={60} onChange={(e) => setName(e.target.value)} required value={name} />
        </label>
        <div className="confirm-dialog__actions">
          <button className="button button--secondary" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="button button--primary" disabled={busy || !name.trim()} type="submit">
            {busy ? "Saving…" : "Save name"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

interface ResetDrawsDialogProps extends DialogProps {
  event: HostEvent | null;
  onReset: (participants: ResetParticipants) => void;
}

function normalizeName(name: string): string {
  return name.normalize("NFKC").trim().toLowerCase();
}

export function ResetDrawsDialog({ open, busy, event, onClose, onReset }: ResetDrawsDialogProps) {
  const [names, setNames] = useState(() => event?.participants.map(({ name }) => name).join("\n") ?? "");
  const [error, setError] = useState<string | null>(null);
  const dialog = useModalDialog(open, busy, onClose);

  function submit(eventObject: FormEvent<HTMLFormElement>) {
    eventObject.preventDefault();
    if (!event) return;
    const nameList = names.split(/\r\n|\n|\r/).map((name) => name.trim()).filter(Boolean);
    const idByName = new Map(event.participants.map(({ id, name }) => [normalizeName(name), id]));
    const participants = nameList.map((name) => ({
      id: idByName.get(normalizeName(name)) ?? null,
      name,
    }));
    const parsed = resetEventSchema.safeParse({ confirmReset: true, participants });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the participant list and try again.");
      return;
    }
    setError(null);
    onReset(parsed.data.participants);
  }

  return (
    <dialog
      aria-describedby="reset-draws-description"
      aria-labelledby="reset-draws-title"
      className="confirm-dialog management-dialog"
      onCancel={dialog.handleCancel}
      onClose={dialog.handleClose}
      ref={dialog.dialogRef}
    >
      <form onSubmit={submit}>
        <h2 id="reset-draws-title">Reset every bunot?</h2>
        <p id="reset-draws-description">
          Every assignment will be replaced, all saved browser sessions will be revoked, and everyone will return to Pending. The invitation link stays the same. Edit the list only here; changes also require this full reset.
        </p>
        <label className="field">
          <span>Participants · one name per line</span>
          <textarea
            aria-describedby={error ? "reset-participants-error" : "reset-participants-help"}
            aria-invalid={Boolean(error)}
            maxLength={6200}
            onChange={(e) => setNames(e.target.value)}
            rows={Math.min(8, Math.max(4, event?.participants.length ?? 4))}
            value={names}
          />
        </label>
        {error ? <small className="field-error" id="reset-participants-error">{error}</small> : null}
        <p className="field-help" id="reset-participants-help">Keep names unchanged to preserve participant IDs. Add or remove lines to change the list.</p>
        <div className="confirm-dialog__actions">
          <button className="button button--secondary" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="button button--danger" disabled={busy} type="submit">
            {busy ? "Resetting…" : "Confirm full reset"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
