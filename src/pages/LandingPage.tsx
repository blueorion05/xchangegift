import { ArrowRight, LockKeyhole } from "lucide-react";
import { Link } from "react-router-dom";
import { Brand } from "../components/Brand";
import { GiftArtwork } from "../components/GiftArtwork";
import { PageHeader } from "../components/PageHeader";
import { SiteFooter } from "../components/SiteFooter";

export function LandingPage() {
  return (
    <div className="app-shell">
      <PageHeader />
      <main>
        <section aria-labelledby="landing-title" className="landing-hero page-width">
          <div className="landing-hero__copy">
            <h1 id="landing-title">Make giving<br className="desktop-break" /> a surprise.</h1>
            <p className="landing-hero__intro">
              A thoughtful little bunutan for friends, family, classmates, and teams.
            </p>
            <div className="landing-hero__actions">
              <Link className="button button--primary button--large" to="/host/sign-in?returnTo=%2Fhost%2Fcreate">
                <span>Create a Bunutan</span>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <p className="landing-hero__privacy">
                <LockKeyhole aria-hidden="true" size={15} />
                <span>One invitation. One recipient each. No redrawing.</span>
              </p>
            </div>
          </div>
          <div className="landing-hero__art" aria-label="A wrapped gift with a blank gift tag" role="img">
            <GiftArtwork />
            <p className="art-caption">A little surprise, wrapped just for you.</p>
          </div>
        </section>

        <section aria-label="How the exchange works" className="exchange-rhythm page-width">
          <p>Set the rules</p>
          <span aria-hidden="true" className="exchange-rhythm__thread" />
          <p>Share one invitation</p>
          <span aria-hidden="true" className="exchange-rhythm__thread" />
          <p>Let the surprise unfold</p>
        </section>

        <section className="landing-note page-width">
          <p>For BS, family dinners, classroom parties, office gatherings, and every little reason to give.</p>
          <Link className="text-link" to="/host/sign-in?returnTo=%2Fhost%2Fcreate">
            Start a bunutan <ArrowRight aria-hidden="true" size={16} />
          </Link>
        </section>
      </main>
      <SiteFooter>
        <Brand compact />
        <p>Keep the bunutan kind. Keep the result secret.</p>
      </SiteFooter>
    </div>
  );
}
