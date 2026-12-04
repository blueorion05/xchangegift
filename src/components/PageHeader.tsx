import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Brand } from "./Brand";
import { useAuth } from "../auth/AuthContext";

export function PageHeader() {
  const { user, signOutHost } = useAuth();
  const navigate = useNavigate();
  const [signOutError, setSignOutError] = useState<string | null>(null);

  async function handleSignOut() {
    try {
      await signOutHost();
      navigate("/");
    } catch {
      setSignOutError("You could not be signed out. Please try again.");
    }
  }

  return (
    <header className="site-header">
      <div className="site-header__inner">
        <Brand />
        <nav aria-label="Main navigation" className="site-nav">
          {user ? (
            <>
              <Link className="site-nav__link" to="/host/events">My exchanges</Link>
              <button className="quiet-button" onClick={handleSignOut} type="button">
                <LogOut aria-hidden="true" size={16} />
                <span>Sign out</span>
              </button>
            </>
          ) : (
            <Link className="site-nav__link" to="/host/sign-in">Host sign in</Link>
          )}
        </nav>
      </div>
      {signOutError ? <p className="site-header__error" role="alert">{signOutError}</p> : null}
    </header>
  );
}
