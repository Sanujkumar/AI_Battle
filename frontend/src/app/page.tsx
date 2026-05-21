"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/store";
import { api } from "@/lib/api";

export default function HomePage() {
  const router = useRouter();
  const { user, setUser } = useStore();
  const [name, setName] = useState("");
  const [challenge, setChallenge] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [mode, setMode] = useState<"login" | "home">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // On mount: restore identity from localStorage and verify with backend
  useEffect(() => {
    const token = localStorage.getItem("battle_token");
    if (!token) return;

    if (user) {
      setMode("home");
      return;
    }

    // Token exists but no user in store — restore from backend
    api.me()
      .then((userData) => {
        setUser(userData);
        setMode("home");
      })
      .catch(() => {
        localStorage.removeItem("battle_token");
        setMode("login");
      });
  }, []);

  const handleLogin = async () => {
    if (name.trim().length < 2) {
      setError("Name must be at least 2 characters");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const userData = await api.login(name.trim());
      localStorage.setItem("battle_token", userData.token);
      setUser(userData);
      setMode("home");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateRoom = async () => {
    if (challenge.trim().length < 5) {
      setError("Challenge must be at least 5 characters");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const room = await api.createRoom(challenge.trim());
      router.push(`/room/${room.code}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async () => {
    const code = roomCode.trim().toLowerCase();
    if (!code) {
      setError("Enter a room code");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await api.joinRoom(code);
      router.push(`/room/${code}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  if (mode === "login") {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-battle-accent/5 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-battle-cyan/5 rounded-full blur-3xl" />
        </div>

        <div className="relative w-full max-w-md animate-fade-in">
          <div className="text-center mb-12">
            <h1 className="font-display text-7xl text-battle-text tracking-widest glitch-text" data-text="BATTLE ROOM">
              BATTLE ROOM
            </h1>
            <p className="font-mono text-battle-dim text-sm mt-3 tracking-widest">
              AI CREATIVE ARENA
            </p>
          </div>

          <div className="bg-battle-surface border border-battle-border rounded-2xl p-8">
            <p className="text-battle-dim text-sm font-mono mb-6">ENTER YOUR CALLSIGN</p>
            <input
              type="text"
              placeholder="Your name..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleLogin()}
              className="w-full bg-battle-bg border border-battle-muted rounded-xl px-4 py-3 text-battle-text placeholder-battle-dim font-body focus:outline-none focus:border-battle-accent transition-colors"
            />
            {error && <p className="text-battle-accent font-mono text-xs mt-3">{error}</p>}
            <button
              onClick={handleLogin}
              disabled={loading}
              className="mt-4 w-full bg-battle-accent hover:bg-battle-accent/80 disabled:opacity-50 text-white font-display text-xl tracking-widest py-3 rounded-xl transition-all active:scale-95"
            >
              {loading ? "ENTERING..." : "ENTER ARENA"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 py-12">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-0 left-1/3 w-96 h-96 bg-battle-accent/5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/3 w-96 h-96 bg-battle-cyan/5 rounded-full blur-3xl" />
      </div>

      <div className="relative max-w-2xl mx-auto animate-fade-in">
        <div className="flex items-center justify-between mb-12">
          <div>
            <h1 className="font-display text-5xl text-battle-text tracking-widest">BATTLE ROOM</h1>
            <p className="font-mono text-battle-dim text-xs mt-1">
              WELCOME, <span className="text-battle-cyan">{user?.name?.toUpperCase()}</span>
            </p>
          </div>
          <button
            onClick={() => {
              useStore.getState().logout();
              setMode("login");
            }}
            className="font-mono text-battle-dim text-xs hover:text-battle-accent transition-colors"
          >
            LOGOUT
          </button>
        </div>

        <div className="grid gap-4">
          {/* CREATE ROOM */}
          <div className="bg-battle-surface border border-battle-border rounded-2xl p-6">
            <p className="font-mono text-battle-dim text-xs mb-4 tracking-widest">HOST — CREATE ROOM</p>
            <textarea
              placeholder="Enter your creative challenge (e.g. Create the most insane luxury cyberpunk perfume campaign for Gen-Z)..."
              value={challenge}
              onChange={(e) => setChallenge(e.target.value)}
              rows={3}
              className="w-full bg-battle-bg border border-battle-muted rounded-xl px-4 py-3 text-battle-text placeholder-battle-dim font-body text-sm focus:outline-none focus:border-battle-accent transition-colors resize-none"
            />
            <button
              onClick={handleCreateRoom}
              disabled={loading}
              className="mt-3 w-full bg-battle-accent hover:bg-battle-accent/80 disabled:opacity-50 text-white font-display text-lg tracking-widest py-3 rounded-xl transition-all active:scale-95 animate-pulse-glow"
            >
              {loading ? "CREATING..." : "CREATE ROOM"}
            </button>
          </div>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-battle-border" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-battle-bg px-4 font-mono text-battle-dim text-xs">OR</span>
            </div>
          </div>

          {/* JOIN ROOM */}
          <div className="bg-battle-surface border border-battle-border rounded-2xl p-6">
            <p className="font-mono text-battle-dim text-xs mb-4 tracking-widest">PARTICIPANT — JOIN ROOM</p>
            <input
              type="text"
              placeholder="Room code (e.g. abc123)..."
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toLowerCase())}
              onKeyDown={(e) => e.key === "Enter" && handleJoinRoom()}
              className="w-full bg-battle-bg border border-battle-muted rounded-xl px-4 py-3 text-battle-text placeholder-battle-dim font-mono text-lg tracking-widest focus:outline-none focus:border-battle-cyan transition-colors"
            />
            <button
              onClick={handleJoinRoom}
              disabled={loading}
              className="mt-3 w-full bg-battle-surface hover:bg-battle-muted border border-battle-cyan text-battle-cyan disabled:opacity-50 font-display text-lg tracking-widest py-3 rounded-xl transition-all active:scale-95"
            >
              {loading ? "JOINING..." : "JOIN ROOM"}
            </button>
          </div>

          {error && (
            <p className="text-battle-accent font-mono text-xs text-center">{error}</p>
          )}
        </div>
      </div>
    </div>
  );
}
