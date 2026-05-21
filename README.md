# AI Creative Battle Room

A real-time multiplayer platform where participants compete in AI-powered creative challenges judged by a human host.

---

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL database (local or [NeonDB](https://neon.tech))
- Optional: Gemini API key (mock provider used if missing)

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env
# Edit .env: fill DATABASE_URL and optionally GEMINI_API_KEY
npx prisma generate --schema=prisma/schema.prisma
npx prisma db push --schema=prisma/schema.prisma
npm run dev   # http://localhost:4000
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env
# NEXT_PUBLIC_API_URL=http://localhost:4000
# NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
npm run dev   # http://localhost:3000
```

### Environment Variables

**backend/.env.example**
```env
DATABASE_URL=postgresql://user:pass@localhost:5432/battleroom
GEMINI_API_KEY=your_gemini_api_key_here   # optional
FRONTEND_URL=http://localhost:3000
PORT=4000
```

**frontend/.env.example**
```env
NEXT_PUBLIC_API_URL=http://localhost:4000
NEXT_PUBLIC_SOCKET_URL=http://localhost:4000
```

---

## Architecture

```
Browser (Next.js 14 + Zustand)
    │
    ├── REST API (Express 4 + TypeScript)
    │       └── Prisma ORM → PostgreSQL
    │
    └── Socket.IO (bidirectional)
            └── Job Worker (in-process async queue)
                    └── AI Provider (Gemini or Mock)
```

**Key design decisions:**
- The backend is the single source of truth. Zustand is used for local UI reactivity only; on any page load or socket reconnect, full room state is re-fetched from the DB.
- Permissions are enforced on the backend. The frontend hides buttons as a UX convenience only.
- Jobs run in an in-process queue (no external dependency needed to run locally). The queue is a lightweight FIFO with backoff retry.

---

## Entity Model

| Entity       | Key Fields | Notes |
|--------------|-----------|-------|
| `User`       | `id`, `name`, `token` | Token is a persistent cuid stored in localStorage. Acts as the auth credential. |
| `Room`       | `code`, `challenge`, `status`, `hostId` | Status: `WAITING → ACTIVE → FINISHED` |
| `Participant`| `userId`, `roomId`, `eliminated` | Join record. Host is NOT a participant. |
| `Round`      | `roomId`, `number`, `status` | Status: `ACTIVE → FINISHED`. One active at a time. |
| `Submission` | `prompt`, `userId`, `roundId`, `participantId` | One per participant per round (enforced in backend). |
| `Job`        | `submissionId`, `status`, `result`, `error`, `attempts` | Status: `QUEUED → RUNNING → COMPLETED / FAILED / TIMED_OUT` |
| `Score`      | `submissionId`, `points` (0–10), `comment` | Host-assigned. Can be updated. |

---

## Realtime Event Model

All events use Socket.IO rooms keyed by `room.id`.

| Event | Direction | Payload | Effect |
|-------|-----------|---------|--------|
| `room:join` | client → server | `{ roomId, token }` | Server validates auth, joins socket room, emits `room:state` |
| `room:state` | server → client | `{ room }` | Full room hydration (reconnection-safe) |
| `player:joined` | server → room | `{ userId, name }` | Add participant to UI |
| `player:left` | server → room | `{ userId, name }` | Mark offline (display only) |
| `round:start` | server → room | `{ round }` | New round added to UI |
| `round:end` | server → room | `{ round, ranked }` | Round marked finished; show standings |
| `submission:new` | server → room | `{ submission }` | Add submission card to UI |
| `job:update` | server → room | `{ jobId, submissionId, status, result?, error? }` | Update job badge and output in real time |
| `result:ready` | server → room | `{ submissionId, userId, result }` | Redundant signal when generation completes |
| `score:update` | server → room | `{ submissionId, score }` | Update score on submission card |
| `player:eliminated` | server → room | `{ participantId, userId, userName }` | Mark participant eliminated |
| `room:finished` | server → room | `{ leaderboard }` | Show final leaderboard screen |

---

## Generation Job Lifecycle

```
POST /rooms/:code/submit
  ├── Auth check (valid token)
  ├── Role check (not host, is participant, not eliminated)
  ├── Active round check
  ├── Create Submission
  ├── Create Job { status: QUEUED, attempts: 0 }
  ├── Emit submission:new → room
  └── enqueueJob(jobId, roomId)

Job Worker (in-process FIFO queue)
  ├── Pick job from queue
  ├── Update status: RUNNING  →  emit job:update
  ├── Race: aiProvider.generate() vs 30s timeout
  │     ├── SUCCESS → status: COMPLETED, result saved → emit job:update + result:ready
  │     └── FAILURE (transient) → retry with exponential backoff up to 3 attempts
  │           └── After max attempts → status: FAILED, error saved → emit job:update
  │     └── TIMEOUT → status: TIMED_OUT → emit job:update
  └── Process next job (100ms delay)

Retry flow (manual):
  POST /rooms/:code/submit/:jobId/retry
    ├── Auth check (submitter or host only)
    ├── Only FAILED or TIMED_OUT jobs
    ├── Reset status: QUEUED
    ├── Emit job:update QUEUED → room
    └── enqueueJob(jobId, roomId)
```

---

## Role & Permission Logic

All permissions are enforced at the **backend route level**:

| Action | Enforced By | Rule |
|--------|-------------|------|
| Create room | `authMiddleware` + route | Any authenticated user |
| Join room | `authMiddleware` + route | Not host, room not FINISHED |
| Start round | Route | Must be host |
| Submit prompt | Route | Must be participant (not host), not eliminated, active round |
| End round | Route | Must be host |
| Score submission | Route | Must be host |
| Eliminate participant | Route | Must be host |
| Finish room | Route | Must be host |
| Retry job | Route | Must be submitter or host |

The frontend hides buttons as a UX courtesy only. Backend returns 403 for any attempt to violate roles.

---

## Scoring / Battle Mechanism

**Chosen mechanism:** Host-assigned numeric scoring (0–10 per submission) with optional text feedback.

**Why this approach:**
- Simple to implement and understand
- Allows subjective creative evaluation
- Host can re-score to adjust
- Scores persist and are used for final leaderboard

**Weaknesses:**
- Single judge → host bias
- No peer input or community voting
- Score is not relative to round difficulty
- No structured rubric (creativity, relevance, execution)

**Production improvements:**
1. **AI judge**: After round ends, send all submissions to Gemini with a rubric to score them comparatively
2. **Peer voting**: Each participant rates others' outputs anonymously
3. **Structured rubric**: Score separately on creativity, relevance, execution (3 axes, weighted)
4. **ELO-style ranking**: Win/loss relative scoring instead of absolute points

---

## Persistence Model

| What | Persisted | Notes |
|------|-----------|-------|
| User identity | ✅ DB + localStorage token | Survives refresh |
| Room state | ✅ DB | Full state re-fetched on load |
| Participants | ✅ DB | Elimination state persisted |
| Rounds | ✅ DB | All rounds stored |
| Submissions | ✅ DB | All prompts stored |
| Job state & result | ✅ DB | Fetched fresh on reconnect |
| Scores | ✅ DB | Persisted and re-emitted on sync |
| Socket subscriptions | ❌ Ephemeral | Re-established on reconnect via room:state |
| In-memory job queue | ❌ RAM only | Lost on server restart |

---

## Failure Handling

| Scenario | Handling |
|----------|----------|
| AI generation error | Job → FAILED; error message shown; Retry button exposed |
| Generation timeout (30s) | Job → TIMED_OUT; same UX as FAILED + retry |
| Auto-retry on transient errors | Up to 3 attempts with exponential backoff (2s, 4s, 6s) |
| Socket disconnect | Reconnects automatically (5 attempts); `room:state` re-emits full state on rejoin |
| Invalid token | 401 on REST; `error` event on socket |
| Unauthorized action | 403 on REST with clear error message |
| Room not found | 404; frontend redirects to home |
| Duplicate join | Idempotent: returns existing participant |

---

## Known Limitations

1. **In-memory job queue** — lost on server restart. Production: use BullMQ + Redis.
2. **No reconnect event replay** — events emitted while disconnected are lost. `room:state` on reconnect mitigates this by syncing DB state.
3. **Single worker** — jobs are sequential, not parallel. A slow generation blocks the next. Production: worker pool or BullMQ concurrency.
4. **No submission limit per participant per round** — the backend allows one submission per participant per round (no explicit constraint), but UI lets them re-submit. Add a DB unique constraint in production.
5. **No WebSocket auth on initial connection** — auth is per-event (`room:join`), not connection-level. Use `io.use()` middleware for stricter security.
6. **No rate limiting** — REST endpoints have no request throttling.
7. **Gemini API model** — uses `gemini-pro` (may need update to `gemini-1.5-flash` depending on key tier).

---

## What I'd Improve With More Time

1. **BullMQ + Redis** for durable, restartable job queue with dashboards
2. **AI judge round-end** — Gemini ranks all submissions against each other with a structured rubric
3. **Spectator mode** — read-only socket subscription for observers
4. **Round timer** — countdown enforced server-side; round auto-ends when timer expires
5. **Reconnect replay** — store last N events per room in Redis; replay on reconnect
6. **Rate limiting** — per-user submission throttle
7. **Automated tests** — jest unit tests for job worker, socket events, and permission middleware
8. **Hosted deployment** — Railway (backend) + Vercel (frontend) + NeonDB with one-click setup
