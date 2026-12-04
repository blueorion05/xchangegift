import type { GiftRules } from "../../shared/contracts";
import { getRuleLines } from "../lib/format";

export function RuleSummary({ rules }: { rules: GiftRules }) {
  const lines = getRuleLines(rules);
  if (!lines.length) return <p className="quiet-copy">The host didn’t add any extra gift rules.</p>;

  return (
    <ul className="rule-list">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}
