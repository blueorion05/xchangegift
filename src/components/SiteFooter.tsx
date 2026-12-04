import type { ReactNode } from "react";

export function SiteFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className="site-footer page-width">
      {children}
      <p className="site-footer__credit">app made with love by ProjectOrion</p>
    </footer>
  );
}
