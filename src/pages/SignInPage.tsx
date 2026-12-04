import { FirebaseError } from "firebase/app";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { LoadingState } from "../components/LoadingState";
import { PageHeader } from "../components/PageHeader";
import { SiteFooter } from "../components/SiteFooter";
import { useAuth } from "../auth/AuthContext";

function authMessage(error: unknown): string {
  if (!(error instanceof FirebaseError)) {
    return error instanceof Error ? error.message : "Sign-in could not be completed. Try again.";
  }

  if (error.code === "auth/email-already-in-use") return "That email already has a host account. Sign in instead.";
  if (error.code === "auth/invalid-credential") return "That email and password don’t match.";
  if (error.code === "auth/weak-password") return "Choose a password with at least eight characters.";
  if (error.code === "auth/too-many-requests") return "Too many attempts. Wait a little before trying again.";
  if (error.code === "auth/invalid-email") return "Enter a valid email address.";
  return "Sign-in could not be completed. Check your connection and try again.";
}

export function SignInPage() {
  const { user, loading, configured, authError, signIn, signUp, sendResetLink } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestedPath = searchParams.get("returnTo");
  const returnTo =
    requestedPath?.startsWith("/host/") && requestedPath !== "/host/sign-in"
      ? requestedPath
      : "/host/events";

  useEffect(() => {
    if (user) navigate(returnTo, { replace: true });
  }, [navigate, returnTo, user]);

  if (loading) return <LoadingState label="Checking host sign-in" />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === "sign-in") await signIn(email.trim(), password);
      else await signUp(email.trim(), password);
      navigate(returnTo, { replace: true });
    } catch (caught) {
      setError(authMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await sendResetLink(email.trim());
      setMessage("If that address has a host account, Firebase will send it a password reset link.");
    } catch (caught) {
      setError(authMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (user) return <LoadingState label="Opening your host workspace" />;

  return (
    <div className="app-shell">
      <PageHeader />
      <main className="auth-page page-width">
        <div className="auth-page__copy">
          <h1>{mode === "sign-in" ? "Welcome back." : "A little space to host."}</h1>
          <p>
            {mode === "sign-in"
              ? "Sign in to find your bunutan and the links you’ve shared."
              : "Create a host account to set up and manage your gift exchanges."}
          </p>
          <p className="quiet-copy">Participants never need an account or email address.</p>
        </div>

        <form className="form-panel auth-form" onSubmit={(event) => void submit(event)}>
          <h2>{mode === "sign-in" ? "Host sign in" : "Create host account"}</h2>
          {!configured ? (
            <div className="notice notice--warning" role="alert">
              Firebase Authentication isn’t configured. Add the Firebase web settings from `.env.example` to `.env.local`.
            </div>
          ) : null}
          {authError ? <div className="notice notice--error" role="alert">{authError}</div> : null}
          {error ? <div className="notice notice--error" role="alert">{error}</div> : null}
          {message ? <div className="notice notice--success" role="status">{message}</div> : null}

          <label className="field">
            <span>Email address</span>
            <input
              autoComplete="email"
              autoFocus
              disabled={!configured || busy}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
              disabled={!configured || busy}
              minLength={8}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
            {mode === "sign-up" ? <small>Use at least eight characters.</small> : null}
          </label>

          <button className="button button--primary button--full" disabled={!configured || busy} type="submit">
            {busy ? "Please wait…" : mode === "sign-in" ? "Sign in" : "Create account"}
          </button>

          {mode === "sign-in" ? (
            <button className="quiet-button auth-form__reset" disabled={!configured || busy || !email.trim()} onClick={() => void resetPassword()} type="button">
              Send a password reset link
            </button>
          ) : null}

          <p className="auth-form__switch">
            {mode === "sign-in" ? "New to hosting?" : "Already have a host account?"}{" "}
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                setError(null);
                setMessage(null);
              }}
              type="button"
            >
              {mode === "sign-in" ? "Create an account" : "Sign in"}
            </button>
          </p>
          <Link className="text-link auth-form__back" to="/">Back to Bunutan</Link>
        </form>
      </main>
      <SiteFooter>
        <p>Participants choose their own name from one shared invitation. Recipient assignments stay private.</p>
      </SiteFooter>
    </div>
  );
}
