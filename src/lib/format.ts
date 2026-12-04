import type { GiftRules } from "../../shared/contracts";

export function formatBudget(value: number, currency: string): string {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatExchangeDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00Z`));
}

export function getRuleLines(rules: GiftRules): string[] {
  const lines: string[] = [];
  if (rules.exchangeDate) lines.push(`Exchange date · ${formatExchangeDate(rules.exchangeDate)}`);
  if (rules.budget !== null) lines.push(`Gift budget · ${formatBudget(rules.budget, rules.currency)}`);
  if (rules.categoryMode === "shared" && rules.sharedCategory) {
    lines.push(`Gift category · ${rules.sharedCategory}`);
  }
  if (rules.categoryMode === "random") {
    lines.push("Gift category · Each giver receives one category");
  }
  if (rules.instructions) lines.push(`A note from the host · ${rules.instructions}`);
  return lines;
}
