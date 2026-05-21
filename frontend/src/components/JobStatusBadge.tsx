import type { JobStatus } from "@/types";

const config: Record<JobStatus, { label: string; cls: string }> = {
  QUEUED:    { label: "IN QUEUE",   cls: "text-battle-dim border-battle-muted" },
  RUNNING:   { label: "GENERATING", cls: "text-battle-gold border-battle-gold animate-pulse" },
  COMPLETED: { label: "COMPLETE",   cls: "text-battle-cyan border-battle-cyan" },
  FAILED:    { label: "FAILED",     cls: "text-battle-accent border-battle-accent" },
  TIMED_OUT: { label: "TIMED OUT",  cls: "text-orange-400 border-orange-400" },
};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { label, cls } = config[status] ?? config.QUEUED;
  return (
    <span className={`font-mono text-[10px] border rounded px-2 py-0.5 tracking-widest ${cls}`}>
      {label}
    </span>
  );
}
