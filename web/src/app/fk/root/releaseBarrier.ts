export interface RootReleaseBarrier {
  wait: () => Promise<void>;
  retry: () => Promise<void>;
  incomplete: () => boolean;
  requestLogout: () => void;
}

export function rootReleaseBarrier(run: (retry: boolean) => Promise<void>, requestLogout: () => void): RootReleaseBarrier {
  let status: 'running' | 'failed' | 'done' = 'running';
  let current: Promise<void>;

  const start = (retry: boolean): Promise<void> => {
    status = 'running';
    const attempt = Promise.resolve().then(() => run(retry));
    current = attempt;
    void attempt.then(() => { status = 'done'; }, () => { status = 'failed'; });

    return attempt;
  };

  start(false);

  return {
    wait: () => current,
    retry: () => status === 'failed' ? start(true) : current,
    incomplete: () => status !== 'done',
    requestLogout,
  };
}

export const completedRootRelease: RootReleaseBarrier = {
  wait: () => Promise.resolve(),
  retry: () => Promise.resolve(),
  incomplete: () => false,
  requestLogout: () => {},
};
