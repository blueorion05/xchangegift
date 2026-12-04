import { LoaderCircle } from "lucide-react";

export function LoadingState({ label = "Loading your exchange" }: { label?: string }) {
  return (
    <div aria-live="polite" className="loading-state" role="status">
      <LoaderCircle aria-hidden="true" className="loading-state__icon" size={22} />
      <span>{label}</span>
    </div>
  );
}
