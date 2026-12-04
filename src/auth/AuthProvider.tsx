import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AuthContext, type AuthContextValue } from "./AuthContext";
import { firebaseAuth, firebaseConfigured } from "../lib/firebase";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(firebaseAuth));
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseAuth) return;

    return onAuthStateChanged(
      firebaseAuth,
      (nextUser) => {
        setUser(nextUser);
        setAuthError(null);
        setLoading(false);
      },
      () => {
        setUser(null);
        setAuthError("Host sign-in could not be checked. Refresh the page to try again.");
        setLoading(false);
      },
    );
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      configured: firebaseConfigured,
      authError,
      async signIn(email, password) {
        if (!firebaseAuth) throw new Error("Firebase Authentication is not configured.");
        await signInWithEmailAndPassword(firebaseAuth, email, password);
      },
      async signUp(email, password) {
        if (!firebaseAuth) throw new Error("Firebase Authentication is not configured.");
        await createUserWithEmailAndPassword(firebaseAuth, email, password);
      },
      async sendResetLink(email) {
        if (!firebaseAuth) throw new Error("Firebase Authentication is not configured.");
        await sendPasswordResetEmail(firebaseAuth, email);
      },
      async signOutHost() {
        if (!firebaseAuth) throw new Error("Firebase Authentication is not configured.");
        await signOut(firebaseAuth);
      },
    }),
    [authError, loading, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
