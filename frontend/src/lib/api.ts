const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("battle_token");
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${BASE}/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data as T;
}

export const api = {
  login: (name: string) =>
    req<{ id: string; name: string; token: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  me: () => req<{ id: string; name: string; token: string }>("/auth/me"),

  createRoom: (challenge: string) =>
    req<any>("/rooms", { method: "POST", body: JSON.stringify({ challenge }) }),

  getRoom: (code: string) => req<any>(`/rooms/${code}`),

  joinRoom: (code: string) =>
    req<any>(`/rooms/${code}/join`, { method: "POST" }),

  startRound: (code: string) =>
    req<any>(`/rooms/${code}/round/start`, { method: "POST" }),

  endRound: (code: string) =>
    req<any>(`/rooms/${code}/round/end`, { method: "POST" }),

  finishRoom: (code: string) =>
    req<any>(`/rooms/${code}/finish`, { method: "POST" }),

  submitPrompt: (code: string, prompt: string) =>
    req<any>(`/rooms/${code}/submit`, {
      method: "POST",
      body: JSON.stringify({ prompt }),
    }),

  score: (code: string, submissionId: string, points: number, comment?: string) =>
    req<any>(`/rooms/${code}/score`, {
      method: "POST",
      body: JSON.stringify({ submissionId, points, comment }),
    }),

  eliminate: (code: string, participantId: string) =>
    req<any>(`/rooms/${code}/eliminate`, {
      method: "POST",
      body: JSON.stringify({ participantId }),
    }),

  retryJob: (code: string, jobId: string) =>
    req<any>(`/rooms/${code}/submit/${jobId}/retry`, { method: "POST" }),
};
