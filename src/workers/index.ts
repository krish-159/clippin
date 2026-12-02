import { Queue as BullQueue, Worker as BullWorker } from "bullmq";
import { runCampaignAutoCloser } from "./campaign-auto-closer";
import { runNightlyViewSync } from "./nightly-view-sync";
import { runSettlementRoundProcessor } from "./settlement-round-processor";

const connection = {
  host: "localhost",
  port: 6379,
  maxRetriesPerRequest: null as null,
};

async function startWorkers() {
  const queue = new BullQueue("clippin-jobs", { connection });

  await queue.upsertJobScheduler(
    "nightly-view-sync",
    { pattern: "0 0 * * *", tz: "Asia/Kolkata" },
    { name: "nightly-view-sync" }
  );

  await queue.upsertJobScheduler(
    "settlement-round-processor",
    { pattern: "30 0 * * *", tz: "Asia/Kolkata" },
    { name: "settlement-round-processor" }
  );

  await queue.upsertJobScheduler(
    "campaign-auto-closer",
    { pattern: "0 * * * *" },
    { name: "campaign-auto-closer" }
  );

  const worker = new BullWorker(
    "clippin-jobs",
    async (job) => {
      if (job.name === "nightly-view-sync") return runNightlyViewSync();
      if (job.name === "settlement-round-processor") return runSettlementRoundProcessor();
      if (job.name === "campaign-auto-closer") return runCampaignAutoCloser();
      return null;
    },
    { connection }
  );

  worker.on("completed", (job, result) => {
    console.log(`[Worker] Completed ${job.name}:`, result);
  });
  worker.on("failed", (job, err) => {
    console.error(`[Worker] Failed ${job?.name}:`, err);
  });

  console.log("clippin.in BullMQ workers active (Asia/Kolkata cron schedules registered).");
}

if (require.main === module) {
  startWorkers().catch((err) => {
    console.error("Failed to start BullMQ workers:", err);
    process.exit(1);
  });
}
