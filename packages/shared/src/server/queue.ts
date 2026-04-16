import { Queue } from "bullmq";
import IORedis from "ioredis";
import { QUEUE_NAME } from "../constants";
import type { ProcessVideoJob, RenderExportJob } from "../types";
import { env } from "./env";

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

export function enqueueRenderExport(projectId: string) {
  return getJobQueue().add("render_export", { projectId } satisfies RenderExportJob, {
    jobId: `render_export-${projectId}-${Date.now()}`
  });
}
