export function splitAmount(value: number, decimals = 6) {
  const fixed = value.toFixed(decimals);
  const [integer = "0", fraction = ""] = fixed.split(".");
  return { integer: Number(integer).toLocaleString("en-US"), fraction };
}

export function formatAmount(value: number, decimals = 4) {
  return value.toLocaleString("en-US", { maximumFractionDigits: decimals });
}

export function formatUsd(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function shortenHex(value: string, head = 6, tail = 4) {
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}

export function formatEta(seconds: { min: number; max: number }) {
  const minutes = (value: number) => Math.max(1, Math.round(value / 60));
  if (seconds.max <= 90) {
    return `${seconds.min}–${seconds.max}s`;
  }
  return `${minutes(seconds.min)}–${minutes(seconds.max)} min`;
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}
