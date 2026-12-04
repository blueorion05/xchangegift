import { lazy, Suspense } from "react";
import { MotionConfig } from "motion/react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { LoadingState } from "./components/LoadingState";
import { SiteFooter } from "./components/SiteFooter";
import { useAuth } from "./auth/AuthContext";

const CreateEventPage = lazy(() => import("./pages/CreateEventPage").then(({ CreateEventPage }) => ({ default: CreateEventPage })));
const HostDashboardPage = lazy(() => import("./pages/HostDashboardPage").then(({ HostDashboardPage }) => ({ default: HostDashboardPage })));
const HostEventsPage = lazy(() => import("./pages/HostEventsPage").then(({ HostEventsPage }) => ({ default: HostEventsPage })));
const LandingPage = lazy(() => import("./pages/LandingPage").then(({ LandingPage }) => ({ default: LandingPage })));
const ParticipantPage = lazy(() => import("./pages/ParticipantPage").then(({ ParticipantPage }) => ({ default: ParticipantPage })));
const SignInPage = lazy(() => import("./pages/SignInPage").then(({ SignInPage }) => ({ default: SignInPage })));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingState label="Checking host sign-in" />;
  if (!user) {
    const returnTo = `${location.pathname}${location.search}`;
    return <Navigate replace to={`/host/sign-in?returnTo=${encodeURIComponent(returnTo)}`} />;
  }
  return children;
}

function NotFoundPage() {
  return (
    <>
      <main className="not-found page-width">
        <h1>That page isn’t here.</h1>
        <p>Let’s get you back to the exchange.</p>
        <Link className="button button--primary" to="/">Back to Bunutan</Link>
      </main>
      <SiteFooter />
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={<LoadingState label="Loading this page" />}>
        <Routes>
          <Route element={<LandingPage />} path="/" />
          <Route element={<SignInPage />} path="/host/sign-in" />
          <Route
            element={
              <ProtectedRoute>
                <CreateEventPage />
              </ProtectedRoute>
            }
            path="/host/create"
          />
          <Route
            element={
              <ProtectedRoute>
                <HostEventsPage />
              </ProtectedRoute>
            }
            path="/host/events"
          />
          <Route
            element={
              <ProtectedRoute>
                <HostDashboardPage />
              </ProtectedRoute>
            }
            path="/host/events/:eventId"
          />
          <Route element={<ParticipantPage />} path="/draw/:eventId" />
          <Route element={<NotFoundPage />} path="*" />
        </Routes>
      </Suspense>
    </MotionConfig>
  );
}
