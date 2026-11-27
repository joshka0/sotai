// Counts of one gate run: agreements and mismatches per case kind,
// mismatches per cause, and cases not run with their reason.

export const SAMPLES_PER_CAUSE = 3;

export class Results {
  run = new Map<string, number>();
  agreed = new Map<string, number>();
  causes = new Map<string, number>();
  skipped = new Map<string, number>();
  samples = new Map<string, object[]>();
  notes: string[] = [];

  private bump(map: Map<string, number>, key: string, n = 1) {
    map.set(key, (map.get(key) ?? 0) + n);
  }

  agree(kind: string) {
    this.bump(this.run, kind);
    this.bump(this.agreed, kind);
  }

  mismatch(kind: string, cause: string, detail: object) {
    this.bump(this.run, kind);
    this.bump(this.causes, cause);
    const list = this.samples.get(cause) ?? [];

    if (list.length < SAMPLES_PER_CAUSE) list.push({ kind, ...detail });
    this.samples.set(cause, list);
  }

  setup(cause: string, detail: object) {
    this.mismatch('setup', `setup: ${cause}`, detail);
  }

  skip(kind: string, reason: string) {
    this.bump(this.skipped, `${reason} (${kind.split(' ')[0]})`);
  }

  note(kind: string, text: string) {
    if (this.notes.length < 20) this.notes.push(`${kind}: ${text}`);
  }

  get mismatches(): number {
    return [...this.causes.values()].reduce((a, b) => a + b, 0);
  }
  get total(): number {
    return [...this.run.values()].reduce((a, b) => a + b, 0);
  }
  get skippedTotal(): number {
    return [...this.skipped.values()].reduce((a, b) => a + b, 0);
  }
}
