"use client";

import { useState } from "react";
import { api } from "@/lib/api";

interface Props {
  roundId: string;
  roomCode: string;
  hasSubmitted: boolean;
}

export default function SubmissionBox({ roomCode, hasSubmitted }: Props) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(hasSubmitted);

  const handleSubmit = async () => {
    if (text.trim().length < 3) {
      setError("Prompt must be at least 3 characters");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await api.submitPrompt(roomCode, text.trim());
      setText("");
      setSubmitted(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="bg-battle-surface border border-battle-cyan/30 rounded-xl p-4">
        <p className="font-mono text-battle-cyan text-xs tracking-widest">
          ✓ SUBMISSION RECEIVED — GENERATING...
        </p>
      </div>
    );
  }

  return (
    <div className="bg-battle-surface border border-battle-border rounded-xl p-5">
      <p className="font-mono text-battle-dim text-xs mb-3 tracking-widest">YOUR SUBMISSION</p>
      <textarea
        className="w-full bg-battle-bg border border-battle-muted rounded-xl px-4 py-3 text-battle-text placeholder-battle-dim font-body text-sm focus:outline-none focus:border-battle-accent transition-colors resize-none"
        placeholder="Enter your creative prompt..."
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={loading}
        rows={3}
      />
      {error && <p className="font-mono text-battle-accent text-xs mt-2">{error}</p>}
      <button
        onClick={handleSubmit}
        disabled={loading || text.trim().length < 3}
        className="mt-3 w-full bg-battle-accent hover:bg-battle-accent/80 disabled:opacity-50 text-white font-display text-base tracking-widest py-2.5 rounded-xl transition-all active:scale-95"
      >
        {loading ? "SUBMITTING..." : "SUBMIT PROMPT"}
      </button>
    </div>
  );
}
