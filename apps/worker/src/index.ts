import { Worker } from "bullmq";
import { QUEUE_NAME } from "@vokk/shared/constants";
import { getRedisConnection } from "@vokk/shared/server/queue";
import { updateProjectStatus } from "@vokk/shared/server/db";
import { processVideoJob } from "./jobs/processVideo";
import { renderExportJob } from "./jobs/renderExport";

const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    if (job.name === "process_video") {
      await processVideoJob(job.data);
      return;
    }

    if (job.name === "render_export") {
      await renderExportJob(job.data);
      return;
    }

    throw new Error(`Unknown job: ${job.name}`);
  },
  {
    connection: getRedisConnection(),
    concurrency: 1
  }
);

worker.on("ready", () => {
  console.log(`VOKK worker is listening on queue "${QUEUE_NAME}".`);
});

worker.on("completed", (job) => {
  console.log(`Completed ${job.name} (${job.id}).`);
});

worker.on("failed", (job, error) => {
  console.error(`Failed ${job?.name ?? "job"} (${job?.id ?? "unknown"}):`, error);
  const projectId = job?.data?.projectId;
  if (projectId) {
    updateProjectStatus(projectId, "error", error.message);
  }
});

process.on("SIGINT", async () => {
  await worker.close();
  process.exit(0);
});
