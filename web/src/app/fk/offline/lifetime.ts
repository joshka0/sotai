import type { QueryClient } from '@tanstack/react-query';
import { startConnectivity } from '../../offline/connectivity';
import { startSyncEngine } from '../../offline/syncEngine';

interface Activity {
  generation: number;
  stop: () => Promise<void>;
}

export class OfflineLifetime {
  private retired = 0;
  private activity: Activity | null = null;

  open(generation: number, client: QueryClient): Activity | null {
    if (generation <= this.retired) return null;

    if (this.activity) throw new Error('Offline activity is already active');
    const stopConnectivity = startConnectivity();
    const stopEngine = startSyncEngine(client);
    let stopped: Promise<void> | null = null;

    const activity: Activity = {
      generation,
      stop: () => {
        if (stopped) return stopped;

        const attempt = Promise.allSettled([stopEngine(), stopConnectivity()]).then(results => {
          const failed = results.find(result => result.status === 'rejected');

          if (failed?.status === 'rejected') throw failed.reason;

          if (this.activity === activity) this.activity = null;
        });

        stopped = attempt;
        void attempt.catch(() => { if (stopped === attempt) stopped = null; });

        return attempt;
      },
    };

    this.activity = activity;

    return activity;
  }

  retire(generation: number): Promise<void> {
    this.retired = Math.max(this.retired, generation);
    const activity = this.activity;

    return activity?.generation === generation ? activity.stop() : Promise.resolve();
  }
}
