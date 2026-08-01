import { randomUUID } from "node:crypto";
import type { JobState } from "../shared/api";

/**
 * Exports, transcription and AI planning can run for minutes — far longer
 * than a browser should hold a request open. They run as background jobs the
 * client polls instead.
 */

type Job = {
  id: string;
  state: JobState<unknown>;
  finishedAt: number | null;
};

const jobs = new Map<string, Job>();
const FINISHED_TTL_MS = 10 * 60 * 1000;

export function startJob<T>(run: () => Promise<T>): string {
  pruneFinishedJobs();
  const id = randomUUID();
  const job: Job = { id, state: { status: "running", progress: null }, finishedAt: null };
  jobs.set(id, job);

  void run()
    .then((result) => {
      job.state = { status: "done", progress: 1, result };
    })
    .catch((error: unknown) => {
      job.state = { status: "error", progress: null, error: error instanceof Error ? error.message : "The job failed." };
    })
    .finally(() => {
      job.finishedAt = Date.now();
    });

  return id;
}

export function getJobState(jobId: string): JobState<unknown> | null {
  return jobs.get(jobId)?.state ?? null;
}

function pruneFinishedJobs() {
  const cutoff = Date.now() - FINISHED_TTL_MS;
  for (const [id, job] of jobs) {
    if (job.finishedAt !== null && job.finishedAt < cutoff) jobs.delete(id);
  }
}
