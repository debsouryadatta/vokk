import { Queue, type Job } from "bullmq";
import IORedis from "ioredis";
import { QUEUE_NAME } from "../constants";
import type { ProcessVideoJob, RenderExportJob } from "../types";
import { env } from "./env";

const PENDING_RENDER_EXPORT_STATES = ["waiting", "active", "delayed", "prioritized", "waiting-children"] as const;

let connection: IORedis | null = null;
let queue: Queue | null = null;

export function getRedisConnection() {
  if (!connection) {
    connection = new IORedis(env("VOKK_REDIS_URL", env("REDIS_URL", "redis://localhost:6380")), {
      maxRetriesPerRequest: null
    });
  }
  return connection;
}

export function getJobQueue() {
  if (!queue) {
    queue = new Queue(QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 1,
        removeOnComplete: 100,
        removeOnFail: 100
      }
    });
  }
  return queue;
}

export function enqueueProcessVideo(projectId: string) {
  return getJobQueue().add("process_video", { projectId } satisfies ProcessVideoJob, {
    jobId: `process_video-${projectId}`
  });
}

export async function getPendingRenderExportJobs(projectId: string) {
  const jobs = await getJobQueue().getJobs([...PENDING_RENDER_EXPORT_STATES], 0, 1000, false);
  const matches: Array<{ id: string | undefined; state: string }> = [];

  for (const job of jobs) {
    if (!isRenderExportForProject(job, projectId)) continue;
    matches.push({
      id: job.id,
      state: await job.getState()
    });
  }

  return matches;
}

export async function getWorkerCount() {
  return (await getJobQueue().getWorkers()).length;
}

export async function enqueueRenderExport(projectId: string) {
  const existingJobs = await getPendingRenderExportJobs(projectId);
  if (existingJobs.length > 0) {
    return { alreadyQueued: true, job: null, existingJobs };
  }

  const job = await getJobQueue().add("render_export", { projectId } satisfies RenderExportJob, {
    jobId: `render_export-${projectId}-${Date.now()}`
  });

  return { alreadyQueued: false, job, existingJobs: [] };
}

function isRenderExportForProject(job: Job, projectId: string) {
  return job.name === "render_export" && job.data?.projectId === projectId;
}
