-- AlterEnum: add TIMED_OUT to JobStatus
ALTER TYPE "JobStatus" ADD VALUE 'TIMED_OUT';

-- AlterTable: add attempts field to Job
ALTER TABLE "Job" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
