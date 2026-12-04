import { Gift } from "lucide-react";
import { Link } from "react-router-dom";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link aria-label="XchangeGift home" className={`brand${compact ? " brand--compact" : ""}`} to="/">
      <span className="brand__mark" aria-hidden="true">
        <Gift size={19} strokeWidth={1.7} />
      </span>
      <span className="brand__wordmark">XchangeGift</span>
    </Link>
  );
}
