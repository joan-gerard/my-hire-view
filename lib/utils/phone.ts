/**
 * Digits (and optional leading +) for a `tel:` href.
 * Returns null when nothing dialable remains.
 */
export function phoneTelHref(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hasLeadingPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  return `tel:${hasLeadingPlus ? `+${digits}` : digits}`;
}
