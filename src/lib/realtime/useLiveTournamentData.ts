"use client";

import { useEffect, useState } from "react";
import type {
  Announcement,
  College,
  Game,
  Match,
  MatchProof,
  Team,
  Tournament,
} from "@/types/database";

export interface LiveTournamentSnapshot {
  games: Game[];
  colleges: College[];
  teams: Team[];
  tournaments: Tournament[];
  matches: Match[];
  matchProofs: MatchProof[];
  announcements: Announcement[];
}

export function useLiveTournamentData(initial: LiveTournamentSnapshot) {
  const [data, setData] = useState<LiveTournamentSnapshot>(initial);
  const [prevInitial, setPrevInitial] = useState<LiveTournamentSnapshot>(initial);
  const [liveConnected, setLiveConnected] = useState(false);

  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setData(initial);
  }

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        const res = await fetch("/api/public/live", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = (await res.json()) as LiveTournamentSnapshot;
        if (active) setData(json);
      } catch {
        // Ignore transient network errors
      }
    };

    // Poll the server projection; raw database change payloads can contain private columns.
    // Refresh public tournament data
    queueMicrotask(() => {
      if (active) setLiveConnected(true);
    });
    const intervalId = setInterval(refresh, 8000);
    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, []);

  return { data, liveConnected };
}
