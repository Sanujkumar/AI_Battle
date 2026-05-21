"use client";

import { useState } from "react";
import { JobStatusBadge } from "./JobStatusBadge";
import type { Submission } from "@/types";
import { api } from "@/lib/api";

interface Props {
  submission: Submission;
  isHost: boolean;
  roomCode: string;
  onScore: (submissionId: string, points: number, comment?: string) => Promise<void>;
  onRetry: (jobId: string) => void;
}

export function SubmissionCard({ submission, isHost, roomCode, onScore, onRetry }: Props) {
  const [scoring, setScoring] = useState(false);
  const [points, setPoints] = useState(5);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const job = submission.job;
  const totalScore = submission.scores?.reduce((sum, s) => sum + s.points, 0) ?? 0;
  const hasScore = (submission.scores?.length ?? 0) > 0;

  const handleScore = async () => {
    setLoading(true);
    try {
      await onScore(submission.id, points, comment);
      setScoring(false);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async () => {
    if (!job) return;
    setRetrying(true);
    try {
      await api.retryJob(roomCode, job.id);
      onRetry(job.id);
    } catch (e: any) {
      console.error("Retry failed:", e.message);
    } finally {
      setRetrying(false);
    }
  };

  const canRetry = job?.status === "FAILED" || job?.status === "TIMED_OUT";

  return (
    <div className="bg-battle-bg border border-battle-border rounded-xl p-5 animate-slide-up">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <p className="font-mono text-battle-cyan text-xs mb-1">{submission.user.name}</p>
          <p className="text-battle-text text-sm font-body break-words">"{submission.prompt}"</p>
        </div>
        <div className="flex flex-col items-end gap-2 ml-3 flex-shrink-0">
          {job && <JobStatusBadge status={job.status} />}
          {hasScore && (
            <span className="font-display text-battle-gold text-lg">{totalScore}pts</span>
          )}
        </div>
      </div>

      {/* QUEUED state */}
      {job?.status === "QUEUED" && (
        <div className="mt-3 flex items-center gap-2">
          <div className="h-1 flex-1 bg-battle-border rounded-full overflow-hidden">
            <div className="h-full bg-battle-muted rounded-full animate-pulse w-1/3" />
          </div>
          <p className="font-mono text-battle-dim text-xs whitespace-nowrap">Waiting in queue...</p>
        </div>
      )}

      {/* RUNNING state */}
      {job?.status === "RUNNING" && (
        <div className="mt-3 flex items-center gap-2">
          <div className="h-1 flex-1 bg-battle-border rounded-full overflow-hidden">
            <div className="h-full bg-battle-gold rounded-full animate-[pulse_1s_ease-in-out_infinite] w-2/3" />
          </div>
          <p className="font-mono text-battle-gold text-xs whitespace-nowrap">Generating...</p>
        </div>
      )}

      {/* COMPLETED: show result */}
      {job?.status === "COMPLETED" && job.result && (
        <div className="mt-3 bg-battle-surface border border-battle-border/50 rounded-lg p-4">
          <p className="font-mono text-battle-dim text-xs mb-2 tracking-widest">AI OUTPUT</p>
          <p className="text-battle-text text-sm font-body leading-relaxed whitespace-pre-wrap">
            {job.result}
          </p>
        </div>
      )}

      {/* FAILED / TIMED_OUT: show error + retry */}
      {canRetry && (
        <div className="mt-3 bg-battle-accent/10 border border-battle-accent/30 rounded-lg p-4">
          <p className="font-mono text-battle-accent text-xs mb-1">
            {job?.status === "TIMED_OUT" ? "GENERATION TIMED OUT" : "GENERATION FAILED"}
          </p>
          {job?.error && <p className="text-battle-dim text-xs mb-2">{job.error}</p>}
          <button
            onClick={handleRetry}
            disabled={retrying}
            className="font-mono text-xs text-battle-accent border border-battle-accent rounded-lg px-3 py-1 hover:bg-battle-accent/10 transition-colors disabled:opacity-50"
          >
            {retrying ? "RETRYING..." : "↻ RETRY"}
          </button>
        </div>
      )}

      {/* HOST scoring panel — only when completed and host */}
      {isHost && job?.status === "COMPLETED" && (
        <div className="mt-4">
          {!scoring ? (
            <button
              onClick={() => setScoring(true)}
              className="font-mono text-xs text-battle-cyan border border-battle-cyan rounded-lg px-3 py-1 hover:bg-battle-cyan/10 transition-colors"
            >
              {hasScore ? `CHANGE SCORE (${totalScore}pts)` : "SCORE THIS"}
            </button>
          ) : (
            <div className="bg-battle-surface rounded-lg p-4 border border-battle-border">
              <p className="font-mono text-battle-dim text-xs mb-3">SCORE (0–10)</p>
              <div className="flex items-center gap-3 mb-3">
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                  className="flex-1 accent-battle-accent"
                />
                <span className="font-display text-2xl text-battle-gold w-8 text-center">{points}</span>
              </div>
              <input
                type="text"
                placeholder="Feedback comment (optional)..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                className="w-full bg-battle-bg border border-battle-muted rounded-lg px-3 py-2 text-battle-text text-sm font-body focus:outline-none focus:border-battle-accent transition-colors mb-3"
              />
              <div className="flex gap-2">
                <button
                  onClick={handleScore}
                  disabled={loading}
                  className="flex-1 bg-battle-accent hover:bg-battle-accent/80 disabled:opacity-50 text-white font-mono text-xs py-2 rounded-lg transition-all"
                >
                  {loading ? "SAVING..." : "CONFIRM"}
                </button>
                <button
                  onClick={() => setScoring(false)}
                  className="font-mono text-xs text-battle-dim border border-battle-border rounded-lg px-4 py-2 hover:text-battle-text transition-colors"
                >
                  CANCEL
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
