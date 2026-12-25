/** Minimal Prometheus text-exposition parser + query helpers. */

export interface Sample {
  name: string;
  labels: Record<string, string>;
  value: number;
}

const SAMPLE_RE = /^([a-zA-Z_:][a-zA-Z0-9_:]*)(\{[^}]*\})?\s+([^\s]+)/;

function parseLabels(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  const labels: Record<string, string> = {};
  const body = raw.slice(1, -1);
  const pairRe = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"\\])*)"/g;
  let match: RegExpExecArray | null;
  while ((match = pairRe.exec(body)) !== null) {
    labels[match[1]] = match[2].replace(/\\"/g, '"').replace(/\\n/g, "\n");
  }
  return labels;
}

/** Parse exposition text into a flat list of samples (comments are ignored). */
export function parsePrometheus(text: string): Sample[] {
  const out: Sample[] = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = SAMPLE_RE.exec(trimmed);
    if (!match) continue;
    const value = Number(match[3]);
    if (Number.isNaN(value) || !Number.isFinite(value)) continue;
    out.push({ name: match[1], labels: parseLabels(match[2]), value });
  }
  return out;
}

/** Filter samples by metric name and an optional label matcher. */
export function select(
  samples: Sample[],
  name: string,
  match?: Record<string, string>,
): Sample[] {
  return samples.filter((s) => {
    if (s.name !== name) return false;
    if (!match) return true;
    return Object.entries(match).every(([k, v]) => s.labels[k] === v);
  });
}

/** Sum of all sample values for a metric name. */
export function sumBy(samples: Sample[], name: string, match?: Record<string, string>): number {
  return select(samples, name, match).reduce((acc, s) => acc + s.value, 0);
}

/** Group values by a label and sum them. */
export function groupByLabel(
  samples: Sample[],
  name: string,
  label: string,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of select(samples, name)) {
    const key = s.labels[label] ?? "unknown";
    out[key] = (out[key] ?? 0) + s.value;
  }
  return out;
}

/**
 * Estimate a quantile from Prometheus histogram buckets
 * (`<name>_bucket` with an `le` label).
 */
export function histogramQuantile(samples: Sample[], baseName: string, q: number): number {
  const buckets = select(samples, `${baseName}_bucket`)
    .map((s) => ({ le: Number(s.labels.le), value: s.value }))
    .filter((b) => Number.isFinite(b.le))
    .sort((a, b) => a.le - b.le);

  if (buckets.length === 0) return Number.NaN;

  const total =
    select(samples, `${baseName}_count`).reduce((a, s) => a + s.value, 0) ||
    buckets[buckets.length - 1].value;
  if (total === 0) return 0;

  const rank = q * total;
  let prevLe = 0;
  let prevCount = 0;
  for (const b of buckets) {
    if (b.value >= rank) {
      if (b.le === Infinity) return prevLe;
      const span = b.value - prevCount;
      if (span === 0) return b.le;
      const fraction = (rank - prevCount) / span;
      return prevLe + fraction * (b.le - prevLe);
    }
    prevLe = b.le;
    prevCount = b.value;
  }
  return prevLe;
}

/** A single point in a rolling in-memory time series. */
export interface Point {
  t: number;
  v: number;
}

/** Keep only the most recent `max` points. */
export function pushPoint(series: Point[], point: Point, max = 90): Point[] {
  const next = [...series, point];
  return next.length > max ? next.slice(next.length - max) : next;
}
