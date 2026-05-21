"use client";

import type { Participant } from "@/types";

interface Props {
  participants: Participant[];
  hostId: string;
  currentUserId: string;
  isHost: boolean;
  roomCode: string;
  onEliminate: (participantId: string) => void;
}

export function ParticipantList({
  participants,
  hostId,
  currentUserId,
  isHost,
  onEliminate,
}: Props) {

  if (participants.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="font-mono text-battle-dim text-xs">
          WAITING FOR PARTICIPANTS...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {participants.map((p) => (
        <div
          key={p.id}
          className={`flex items-center justify-between px-4 py-3 rounded-xl border ${
            p.eliminated
              ? "border-battle-border bg-battle-bg/50 opacity-50"
              : "border-battle-border bg-battle-surface"
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-2 h-2 rounded-full ${
                p.eliminated
                  ? "bg-battle-dim"
                  : "bg-battle-cyan animate-pulse"
              }`}
            />
            <span className="font-body text-sm text-battle-text">
              {p.user.name}

              {p.userId === currentUserId && (
                <span className="ml-2 text-xs text-battle-dim">
                  (you)
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {p.eliminated && (
              <span className="text-xs text-battle-accent">
                ELIMINATED
              </span>
            )}

            {isHost &&
              !p.eliminated &&
              p.userId !== hostId && (
                <button
                  onClick={() => onEliminate(p.id)}
                  className="text-xs text-battle-accent border px-2 py-0.5 rounded"
                >
                  ELIMINATE
                </button>
              )}
          </div>
        </div>
      ))}
    </div>
  );
}