export type JobStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "FAILED" | "TIMED_OUT";
export type RoomStatus = "WAITING" | "ACTIVE" | "FINISHED";
export type RoundStatus = "ACTIVE" | "FINISHED";

export interface User {
  id: string;
  name: string;
  token: string;
}

export interface Job {
  id: string;
  submissionId: string;
  status: JobStatus;
  result: string | null;
  error: string | null;
  attempts?: number;
}

export interface Score {
  id: string;
  points: number;
  comment: string | null;
}

export interface Submission {
  id: string;
  prompt: string;
  userId: string;
  roundId: string;
  participantId: string;
  user: { id: string; name: string };
  job: Job | null;
  scores: Score[];
}

export interface Participant {
  id: string;
  userId: string;
  roomId: string;
  eliminated: boolean;
  user: { id: string; name: string };
  submissions: Submission[];
}

export interface Round {
  id: string;
  number: number;
  status: RoundStatus;
  startedAt?: string;
  endedAt?: string | null;
  submissions: Submission[];
}

export interface Room {
  id: string;
  code: string;
  challenge: string;
  status: RoomStatus;
  hostId: string;
  host: { id: string; name: string };
  participants: Participant[];
  rounds: Round[];
}

export interface LeaderboardEntry {
  participantId: string;
  userId: string;
  name: string;
  eliminated: boolean;
  totalScore: number;
}
