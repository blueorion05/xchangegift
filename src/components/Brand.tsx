import { Link } from "react-router-dom";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link aria-label="Bunutan home" className={`brand${compact ? " brand--compact" : ""}`} to="/">
      <span className="brand__mark" aria-hidden="true">
        <img alt="" src="/Smiling%20Gift%20Box%20Icon.png" />
      </span>
      <span className="brand__wordmark">Bunutan</span>
    </Link>
  );
}
