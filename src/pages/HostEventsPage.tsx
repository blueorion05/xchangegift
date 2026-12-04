import { ArrowRight, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { HostEvent } from "../../shared/contracts";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { useAuth } from "../auth/AuthContext";
import { apiErrorMessage, getHostEvents } from "../lib/api";
import { formatExchangeDate } from "../lib/format";

export function HostEventsPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<HostEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEvents = useCallback(async () => {
    if (!user) throw new Error("Sign in again to view your exchanges.");
    return getHostEvents(await user.getIdToken());
  }, [user]);

  useEffect(() => {
    let active = true;
    void fetchEvents()
      .then(({ events: nextEvents }) => {
        if (active) {
          setEvents(nextEvents);
          setError(null);
        }
      })
      .catch((caught: unknown) => {
        if (active) setError(apiErrorMessage(caught, "Your exchanges could not be loaded. Try again."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchEvents]);

  async function retryLoadingEvents() {
    setLoading(true);
    setError(null);
    try {
      const { events: nextEvents } = await fetchEvents();
      setEvents(nextEvents);
    } catch (caught) {
      setError(apiErrorMessage(caught, "Your exchanges could not be loaded. Try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <PageHeader />
      <main className="workspace page-width">
        <div className="workspace__heading workspace__heading--actions">
          <div>
            <h1>Your exchanges.</h1>
            <p>Every table you’ve set, gathered in one place.</p>
          </div>
          <Link className="button button--primary" to="/host/create">
            <Plus aria-hidden="true" size={18} />
            <span>New exchange</span>
          </Link>
        </div>

        {loading ? <LoadingState label="Gathering your exchanges" /> : null}
        {error ? (
          <div className="notice notice--error" role="alert">
            <span>{error}</span>
            <button
              className="text-button"
              onClick={() => void retryLoadingEvents()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : null}

        {!loading && !error && !events.length ? (
          <section className="empty-state" aria-labelledby="empty-events-title">
            <div className="empty-state__tag" aria-hidden="true">A blank tag</div>
            <h2 id="empty-events-title">Your first exchange is waiting.</h2>
            <p>Choose the people, set any gift rules, and we’ll make one fair draw for everyone.</p>
            <Link className="button button--primary" to="/host/create">
              Create an exchange <ArrowRight aria-hidden="true" size={17} />
            </Link>
          </section>
        ) : null}

        {!loading && !error && events.length ? (
          <ul aria-label="Your gift exchanges" className="event-list">
            {events.map((event) => (
              <li className="event-list__item" key={event.id}>
                <Link className="event-list__main" to={`/host/events/${event.id}`}>
                  <span className="event-list__title">{event.name}</span>
                  <span className="event-list__meta">
                    {event.exchangeDate ? `${formatExchangeDate(event.exchangeDate)} · ` : ""}
                    {event.participantCount} {event.participantCount === 1 ? "person" : "people"}
                  </span>
                </Link>
                <span className="event-list__progress">
                  {event.drawnCount} of {event.participantCount} drawn
                </span>
                <Link
                  aria-label={`Open ${event.name}`}
                  className="event-list__arrow"
                  to={`/host/events/${event.id}`}
                >
                  <ArrowRight aria-hidden="true" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </main>
      <footer className="site-footer page-width">
        <p>Private links are access keys—share each one only with its participant.</p>
      </footer>
    </div>
  );
}
