"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { useStore } from "@/store";
import { api } from "@/lib/api";
import { connectSocket, disconnectSocket } from "@/lib/socket";
import { SubmissionCard } from "@/components/SubmissionCard";
import { ParticipantList } from "@/components/ParticipantList";
import SubmissionBox from "@/components/SubmissionBox";
import type { LeaderboardEntry } from "@/types";

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const code = (params.code as string).toLowerCase();

  const {
    user,
    room,
    setRoom,
    addParticipant,
    addSubmission,
    markEliminated,
    setRoundStarted,
    setRoundEnded,
    applyJobUpdate,
    applyScore,
    setLeaderboard,
    leaderboard,
  } = useStore();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"battle" | "players">("battle");
  const [roundEndedData, setRoundEndedData] = useState<{ ranked: any[] } | null>(null);
  const [hostActionLoading, setHostActionLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const socketSetup = useRef(false);

  const isHost = user?.id === room?.hostId;
  const activeRound = room?.rounds.find((r) => r.status === "ACTIVE");
  const myParticipant = room?.participants.find((p) => p.userId === user?.id);
  const hasSubmittedThisRound = activeRound?.submissions.some(
    (s) => s.userId === user?.id
  );

  // Fetch room state from backend (refresh-safe)
  const fetchRoom = useCallback(async () => {
    if (!code) return;
    try {
      const data = await api.getRoom(code);
      setRoom(data);
    } catch {
      router.push("/");
    } finally {
      setLoading(false);
    }
  }, [code, setRoom, router]);

  // Ensure user is authenticated
  useEffect(() => {
    if (!user) {
      const token = localStorage.getItem("battle_token");
      if (!token) {
        router.push("/");
        return;
      }
      api.me()
        .then((u) => useStore.getState().setUser(u))
        .catch(() => router.push("/"));
      return;
    }
    fetchRoom();
  }, [user]);

  // Socket setup — runs once room is loaded
  useEffect(() => {
    if (!room || !user || socketSetup.current) return;
    socketSetup.current = true;

    const socket = connectSocket();

    // Join room channel (host or participant)
    socket.emit("room:join", { roomId: room.id, token: user.token });

    // Full room state sync (reconnection-safe)
    socket.on("room:state", ({ room: freshRoom }: any) => {
      setRoom(freshRoom);
    });

    socket.on("player:joined", ({ userId, name }: any) => {
      addParticipant({ userId, user: { id: userId, name }, eliminated: false, submissions: [] });
    });

    socket.on("round:start", ({ round }: any) => {
      setRoundStarted(round);
      setRoundEndedData(null);
    });

    socket.on("round:end", ({ round, ranked }: any) => {
      setRoundEnded(round, ranked);
      setRoundEndedData({ ranked });
    });

    socket.on("room:finished", ({ leaderboard: lb }: any) => {
      setLeaderboard(lb);
      setRoom({ ...room, status: "FINISHED" });
    });

    socket.on("submission:new", ({ submission }: any) => {
      addSubmission(submission);
    });

    socket.on("job:update", ({ submissionId, status, result, error }: any) => {
      applyJobUpdate(submissionId, { status, result: result ?? null, error: error ?? null });
    });

    socket.on("score:update", ({ submissionId, score }: any) => {
      applyScore(submissionId, score);
    });

    socket.on("player:eliminated", ({ participantId }: any) => {
      markEliminated(participantId);
    });

    socket.on("error", ({ message }: any) => {
      setError(message);
    });

    return () => {
      socket.off("room:state");
      socket.off("player:joined");
      socket.off("round:start");
      socket.off("round:end");
      socket.off("room:finished");
      socket.off("submission:new");
      socket.off("job:update");
      socket.off("score:update");
      socket.off("player:eliminated");
      socket.off("error");
      disconnectSocket();
      socketSetup.current = false;
    };
  }, [room?.id, user?.id]);

  const handleScore = async (submissionId: string, points: number, comment?: string) => {
    await api.score(code, submissionId, points, comment);
  };

  const handleEliminate = async (participantId: string) => {
    try {
      await api.eliminate(code, participantId);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleStartRound = async () => {
    setHostActionLoading(true);
    try {
      await api.startRound(code);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setHostActionLoading(false);
    }
  };

  const handleEndRound = async () => {
    setHostActionLoading(true);
    try {
      await api.endRound(code);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setHostActionLoading(false);
    }
  };

  const handleFinishRoom = async () => {
    if (!confirm("End the battle and reveal the final leaderboard?")) return;
    setHostActionLoading(true);
    try {
      await api.finishRoom(code);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setHostActionLoading(false);
    }
  };

  const handleRetry = (jobId: string) => {
    const submission = room?.rounds.flatMap((r) => r.submissions).find((s) => s.job?.id === jobId);
    if (!submission) return;
    applyJobUpdate(submission.id, { status: "QUEUED", error: null });
  };

  const copyRoomLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/room/${code}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="font-mono text-battle-dim text-sm animate-pulse">LOADING BATTLE ROOM...</p>
      </div>
    );
  }

  if (!room) return null;

  // FINISHED: show leaderboard
  if (room.status === "FINISHED" && leaderboard) {
    return (
      <div className="min-h-screen max-w-2xl mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="font-display text-5xl text-battle-text tracking-widest mb-2">BATTLE OVER</h1>
          <p className="font-mono text-battle-dim text-xs">FINAL LEADERBOARD</p>
        </div>
        <div className="space-y-3">
          {leaderboard.map((entry: LeaderboardEntry, i) => (
            <div
              key={entry.participantId}
              className={`flex items-center justify-between px-5 py-4 rounded-xl border ${
                i === 0 ? "border-battle-gold bg-battle-gold/10" : "border-battle-border bg-battle-surface"
              } ${entry.eliminated ? "opacity-50" : ""}`}
            >
              <div className="flex items-center gap-3">
                <span className={`font-display text-2xl ${i === 0 ? "text-battle-gold" : "text-battle-dim"}`}>
                  #{i + 1}
                </span>
                <span className="font-body text-battle-text">
                  {entry.name}
                  {entry.eliminated && <span className="ml-2 text-xs text-battle-accent">(eliminated)</span>}
                </span>
              </div>
              <span className="font-display text-xl text-battle-cyan">{entry.totalScore}pts</span>
            </div>
          ))}
        </div>
        <button
          onClick={() => router.push("/")}
          className="mt-8 w-full border border-battle-border text-battle-dim font-mono text-xs py-3 rounded-xl hover:text-battle-text transition-colors"
        >
          BACK TO LOBBY
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="font-display text-2xl text-battle-text tracking-widest">
            ROOM: <span className="text-battle-cyan">{room.code.toUpperCase()}</span>
          </h1>
          <p className="font-mono text-battle-dim text-xs mt-1 max-w-sm">{room.challenge}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <button
            onClick={copyRoomLink}
            className="font-mono text-xs text-battle-cyan border border-battle-cyan/50 rounded-lg px-3 py-1 hover:bg-battle-cyan/10 transition-colors"
          >
            {copied ? "✓ COPIED!" : "COPY LINK"}
          </button>
          <span className={`font-mono text-xs px-2 py-0.5 rounded border ${
            room.status === "ACTIVE" ? "text-battle-gold border-battle-gold animate-pulse" :
            room.status === "FINISHED" ? "text-battle-dim border-battle-dim" :
            "text-battle-dim border-battle-dim"
          }`}>
            {room.status}
          </span>
          {isHost && (
            <span className="font-mono text-[10px] text-battle-accent">HOST</span>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 bg-battle-accent/10 border border-battle-accent/30 rounded-xl px-4 py-3">
          <p className="font-mono text-battle-accent text-xs">{error}</p>
        </div>
      )}

      {/* Host controls */}
      {isHost && (
        <div className="mb-6 bg-battle-surface border border-battle-border rounded-xl p-4">
          <p className="font-mono text-battle-dim text-xs mb-3 tracking-widest">HOST CONTROLS</p>
          <div className="flex flex-wrap gap-2">
            {!activeRound && room.status !== "FINISHED" && (
              <button
                onClick={handleStartRound}
                disabled={hostActionLoading}
                className="bg-battle-accent hover:bg-battle-accent/80 disabled:opacity-50 text-white font-mono text-xs px-4 py-2 rounded-lg transition-all"
              >
                {hostActionLoading ? "..." : activeRound ? "ALREADY ACTIVE" : `START ROUND ${room.rounds.length + 1}`}
              </button>
            )}
            {activeRound && (
              <button
                onClick={handleEndRound}
                disabled={hostActionLoading}
                className="bg-battle-gold/20 border border-battle-gold text-battle-gold hover:bg-battle-gold/30 disabled:opacity-50 font-mono text-xs px-4 py-2 rounded-lg transition-all"
              >
                {hostActionLoading ? "..." : "END ROUND"}
              </button>
            )}
            {!activeRound && room.rounds.length > 0 && room.status !== "FINISHED" && (
              <button
                onClick={handleFinishRoom}
                disabled={hostActionLoading}
                className="border border-battle-accent text-battle-accent hover:bg-battle-accent/10 disabled:opacity-50 font-mono text-xs px-4 py-2 rounded-lg transition-all"
              >
                FINISH BATTLE
              </button>
            )}
          </div>
        </div>
      )}

      {/* Round-end result banner */}
      {roundEndedData && (
        <div className="mb-6 bg-battle-surface border border-battle-gold/30 rounded-xl p-4">
          <p className="font-mono text-battle-gold text-xs mb-2 tracking-widest">ROUND ENDED — ROUND STANDINGS</p>
          {roundEndedData.ranked.map((r: any, i: number) => (
            <div key={r.submissionId} className="flex justify-between font-mono text-xs py-1 border-b border-battle-border last:border-0">
              <span className="text-battle-dim">#{i + 1} {r.userName}</span>
              <span className="text-battle-cyan">{r.total}pts</span>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        {["battle", "players"].map((t) => (
          <button
            key={t}
            onClick={() => setTab(t as any)}
            className={`font-mono text-xs px-4 py-2 rounded-lg border transition-colors ${
              tab === t
                ? "border-battle-accent text-battle-accent bg-battle-accent/10"
                : "border-battle-border text-battle-dim hover:text-battle-text"
            }`}
          >
            {t.toUpperCase()}
          </button>
        ))}
      </div>

      {/* Battle tab */}
      {tab === "battle" && (
        <div className="space-y-4">
          {/* Waiting state */}
          {!activeRound && room.status === "WAITING" && (
            <div className="text-center py-12">
              <p className="font-mono text-battle-dim text-sm">
                {isHost ? "Start the first round when everyone's ready." : "Waiting for host to start the round..."}
              </p>
            </div>
          )}

          {/* Participant submission box */}
          {activeRound && !isHost && !myParticipant?.eliminated && (
            <SubmissionBox
              roundId={activeRound.id}
              roomCode={code}
              hasSubmitted={!!hasSubmittedThisRound}
            />
          )}

          {/* Eliminated notice */}
          {myParticipant?.eliminated && (
            <div className="bg-battle-accent/10 border border-battle-accent/30 rounded-xl p-4 text-center">
              <p className="font-mono text-battle-accent text-sm">YOU HAVE BEEN ELIMINATED</p>
              <p className="font-mono text-battle-dim text-xs mt-1">You can still watch the battle unfold.</p>
            </div>
          )}

          {/* Submissions */}
          {activeRound && activeRound.submissions.length === 0 && (
            <p className="font-mono text-battle-dim text-xs text-center py-8">
              No submissions yet...
            </p>
          )}
          {activeRound?.submissions.map((sub) => (
            <SubmissionCard
              key={sub.id}
              submission={sub}
              isHost={isHost}
              roomCode={code}
              onScore={handleScore}
              onRetry={handleRetry}
            />
          ))}

          {/* Past rounds */}
          {room.rounds.filter((r) => r.status === "FINISHED").map((round) => (
            <div key={round.id} className="mt-4">
              <p className="font-mono text-battle-dim text-xs mb-2">ROUND {round.number} (FINISHED)</p>
              {round.submissions.map((sub) => (
                <SubmissionCard
                  key={sub.id}
                  submission={sub}
                  isHost={false}
                  roomCode={code}
                  onScore={handleScore}
                  onRetry={handleRetry}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Players tab */}
      {tab === "players" && (
        <ParticipantList
          participants={room.participants}
          hostId={room.hostId}
          currentUserId={user?.id || ""}
          isHost={isHost}
          roomCode={code}
          onEliminate={handleEliminate}
        />
      )}
    </div>
  );
}
