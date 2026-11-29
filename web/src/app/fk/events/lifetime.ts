interface Connection {
  controller: AbortController;
  released: Promise<void>;
  finish: () => void;
}

export class EventsLifetime {
  private retired = 0;
  private connections = new Map<number, Connection>();

  open(generation: number): { signal: AbortSignal; cancel: () => void; release: () => void } | null {
    if (generation <= this.retired) return null;

    if (this.connections.has(generation)) throw new Error('An events connection is already active for this session');
    let finish = () => {};

    const released = new Promise<void>(resolve => { finish = resolve; });
    const connection: Connection = { controller: new AbortController(), released, finish };
    this.connections.set(generation, connection);

    return {
      signal: connection.controller.signal,
      cancel: () => connection.controller.abort(),
      release: () => {
        connection.controller.abort();

        if (this.connections.get(generation) === connection) this.connections.delete(generation);
        connection.finish();
      },
    };
  }

  stop(generation: number): Promise<void> {
    this.retired = Math.max(this.retired, generation);
    const connection = this.connections.get(generation);

    if (!connection) return Promise.resolve();
    connection.controller.abort();

    return connection.released;
  }
}
