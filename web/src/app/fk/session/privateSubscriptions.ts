interface Lease {
  controller: AbortController;
  released: Promise<void>;
  finish: () => void;
}

export class PrivateSubscriptions {
  private retired = 0;
  private leases = new Map<number, Set<Lease>>();

  open(generation: number): { signal: AbortSignal; release: () => void } | null {
    if (generation <= this.retired) return null;
    let finish = () => {};

    const released = new Promise<void>(resolve => { finish = resolve; });
    const lease = { controller: new AbortController(), released, finish };
    const leases = this.leases.get(generation) ?? new Set<Lease>();
    leases.add(lease);
    this.leases.set(generation, leases);

    return {
      signal: lease.controller.signal,
      release: () => {
        leases.delete(lease);

        if (!leases.size && this.leases.get(generation) === leases) this.leases.delete(generation);
        lease.finish();
      },
    };
  }

  stop(generation: number): Promise<void> {
    this.retired = Math.max(this.retired, generation);
    const leases = [...(this.leases.get(generation) ?? [])];

    for (const lease of leases) lease.controller.abort();

    return Promise.all(leases.map(lease => lease.released)).then(() => undefined);
  }
}
