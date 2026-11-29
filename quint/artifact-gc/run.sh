#!/bin/sh
# Use an existing disposable database only. run-local.py creates and removes its own container.
set -eu
: "${DATABASE_URL:?Set DATABASE_URL to a disposable PostgreSQL database}"
sh quint/artifact-gc/build.sh
python3 quint/artifact-gc/check-model.py
for scenario in LifecycleReplay ConcurrentReplay WriterReplay CancelReplay TouchReplaceReplay; do
  node quint/artifact-gc/replay.mjs "$scenario"
done
for scenario in StorageRemovers StorageWriter StorageCopy; do
  node quint/artifact-gc/storage-replay.mjs "$scenario"
done
python3 quint/artifact-gc/plants.py
