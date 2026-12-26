import { runNotificationWorkerCycle } from "../src/lib/notification-dispatch";
import { prisma } from "../src/lib/prisma";
import { generateWeeklyBatch } from "../src/lib/weekly-reports";

const pollIntervalMs = Number(process.env.NOTIFICATION_WORKER_INTERVAL_MS || 5000);
let stopping = false;
let nextWeeklyCheck = 0;
let weeklyJob: Promise<void> | null = null;

async function main() {
  console.log(`Notification worker started. Poll interval: ${pollIntervalMs}ms`);
  while (!stopping) {
    if (!weeklyJob && Date.now() >= nextWeeklyCheck) {
      weeklyJob = generateWeeklyBatch()
        .then(count => { nextWeeklyCheck = Date.now() + (count === 20 ? 5_000 : 60_000); })
        .catch(() => {
          nextWeeklyCheck = Date.now() + 60_000;
          console.error("Weekly report generation failed, will retry");
        })
        .finally(() => { weeklyJob = null; });
    }
    try {
      const result = await runNotificationWorkerCycle();
      if (result.events > 0 || result.jobs > 0 || result.buddyRequests > 0) {
        console.log(`Notification worker processed events=${result.events}, jobs=${result.jobs}, buddyRequests=${result.buddyRequests}`);
      }
    } catch (error) {
      console.error("Notification worker cycle failed", error);
    }
    await sleep(pollIntervalMs);
  }
}

function sleep(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function shutdown(signal: string) {
  if (stopping) {
    return;
  }
  stopping = true;
  await weeklyJob;
  console.log(`Notification worker received ${signal}, shutting down.`);
  await prisma.$disconnect();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

main()
  .catch((error) => {
    console.error("Notification worker stopped unexpectedly", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
