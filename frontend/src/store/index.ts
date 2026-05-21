import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { User, Room, Job, LeaderboardEntry } from "@/types";

interface AppState {
  user: User | null;
  room: Room | null;
  leaderboard: LeaderboardEntry[] | null;

  setUser: (user: User | null) => void;
  setRoom: (room: Room | null) => void;
  setLeaderboard: (lb: LeaderboardEntry[]) => void;
  resetRoom: () => void;

  applyJobUpdate: (submissionId: string, update: Partial<Job>) => void;
  addParticipant: (participant: any) => void;
  addSubmission: (submission: any) => void;
  markEliminated: (participantId: string) => void;
  setRoundStarted: (round: any) => void;
  setRoundEnded: (round: any, ranked: any[]) => void;
  applyScore: (submissionId: string, score: any) => void;
  logout: () => void;
}

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      room: null,
      leaderboard: null,

      setUser: (user) => set({ user }),
      setRoom: (room) => set({ room }),
      setLeaderboard: (leaderboard) => set({ leaderboard }),
      resetRoom: () => set({ room: null, leaderboard: null }),

      applyJobUpdate: (submissionId, update) =>
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              rounds: state.room.rounds.map((r) => ({
                ...r,
                submissions: r.submissions.map((s) =>
                  s.id === submissionId
                    ? { ...s, job: s.job ? { ...s.job, ...update } : (update as Job) }
                    : s
                ),
              })),
            },
          };
        }),

      addParticipant: (participant) =>
        set((state) => {
          if (!state.room) return {};
          const exists = state.room.participants.some(
            (p) => p.userId === participant.userId || p.id === participant.id
          );
          if (exists) return {};
          return {
            room: {
              ...state.room,
              participants: [...state.room.participants, { ...participant, submissions: [] }],
            },
          };
        }),

      addSubmission: (submission) =>
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              rounds: state.room.rounds.map((r) =>
                r.id === submission.roundId
                  ? {
                      ...r,
                      submissions: r.submissions.some((s) => s.id === submission.id)
                        ? r.submissions
                        : [...r.submissions, submission],
                    }
                  : r
              ),
            },
          };
        }),

      markEliminated: (participantId) =>
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              participants: state.room.participants.map((p) =>
                p.id === participantId ? { ...p, eliminated: true } : p
              ),
            },
          };
        }),

      setRoundStarted: (round) =>
        set((state) => {
          if (!state.room) return {};
          const exists = state.room.rounds.find((r) => r.id === round.id);
          return {
            room: {
              ...state.room,
              status: "ACTIVE",
              rounds: exists
                ? state.room.rounds
                : [...state.room.rounds, { ...round, submissions: [] }],
            },
          };
        }),

      setRoundEnded: (round, _ranked) =>
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              rounds: state.room.rounds.map((r) =>
                r.id === round.id ? { ...r, status: "FINISHED", endedAt: round.endedAt } : r
              ),
            },
          };
        }),

      applyScore: (submissionId, score) =>
        set((state) => {
          if (!state.room) return {};
          return {
            room: {
              ...state.room,
              rounds: state.room.rounds.map((r) => ({
                ...r,
                submissions: r.submissions.map((s) =>
                  s.id === submissionId
                    ? {
                        ...s,
                        scores: s.scores.some((sc) => sc.id === score.id)
                          ? s.scores.map((sc) => (sc.id === score.id ? score : sc))
                          : [...(s.scores || []), score],
                      }
                    : s
                ),
              })),
            },
          };
        }),

      logout: () => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("battle_token");
        }
        set({ user: null, room: null, leaderboard: null });
      },
    }),
    {
      name: "battle-store",
      // Only persist user auth — room state comes from server
      partialize: (state) => ({ user: state.user }),
    }
  )
);
