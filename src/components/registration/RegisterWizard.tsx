"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Plus,
  Trash2,
} from "lucide-react";
import {
  Button,
  Card,
  FileUploader,
  Input,
  Select,
  Stepper,
  useToast,
  type UploadedFileMeta,
} from "@/components/ui";
import type { College, Game } from "@/types/database";
import {
  validateRosterForGame,
  type PlayerInput,
} from "@/lib/registration/validation";

const STEPS = [
  { number: "01", label: "Team" },
  { number: "02", label: "Players" },
  { number: "03", label: "Verification" },
  { number: "04", label: "Review" },
];

const LOCAL_DRAFT_KEY = "apex_register_draft_v1";

function createBlankPlayer(isCaptain: boolean, isSubstitute: boolean): PlayerInput {
  return {
    is_captain: isCaptain,
    is_substitute: isSubstitute,
    full_name: "",
    ingame_name: "",
    ingame_id: "",
    phone: "",
    email: "",
    id_doc_url: null,
  };
}

function syncRosterToGame(prev: PlayerInput[], game?: Game): PlayerInput[] {
  if (!game) return prev;
  const startersNeeded = game.team_size;
  const existingStarters = prev.filter((p) => !p.is_substitute);
  const existingSubs = prev
    .filter((p) => p.is_substitute)
    .slice(0, game.subs_allowed);

  const nextStarters: PlayerInput[] = Array.from(
    { length: startersNeeded },
    (_, idx) =>
      existingStarters[idx]
        ? { ...existingStarters[idx], is_captain: idx === 0, is_substitute: false }
        : createBlankPlayer(idx === 0, false)
  );
  return [...nextStarters, ...existingSubs];
}

export function RegisterWizard({
  colleges,
  games,
  initialVerifiedEmail,
}: {
  colleges: College[];
  games: Game[];
  initialVerifiedEmail: string | null;
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [step, setStep] = useState(1);
  const [teamId, setTeamId] = useState<string | undefined>(undefined);
  const [teamName, setTeamName] = useState("");
  const [teamTag, setTeamTag] = useState("");
  const [collegeId, setCollegeId] = useState(colleges[0]?.id ?? "");
  const [gameId, setGameId] = useState(games[0]?.id ?? "");
  const [prevGameId, setPrevGameId] = useState(gameId);
  const [players, setPlayers] = useState<PlayerInput[]>(() =>
    syncRosterToGame([], games[0])
  );
  const [docMeta, setDocMeta] = useState<Record<number, UploadedFileMeta>>({});
  const [consent, setConsent] = useState(false);

  // Live Step 1 uniqueness checks
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<{
    nameTaken: boolean;
    collegeSlotTaken: boolean;
    conflictTeamName?: string;
  }>({ nameTaken: false, collegeSlotTaken: false });

  // Captain OTP verification inside Step 3
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(
    initialVerifiedEmail
  );
  const [otpEmail, setOtpEmail] = useState(initialVerifiedEmail ?? "");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const selectedGame = useMemo(
    () => games.find((g) => g.id === gameId) ?? games[0],
    [games, gameId]
  );
  const selectedCollege = useMemo(
    () => colleges.find((c) => c.id === collegeId) ?? colleges[0],
    [colleges, collegeId]
  );

  if (gameId !== prevGameId) {
    setPrevGameId(gameId);
    if (selectedGame) {
      setPlayers((prev) => syncRosterToGame(prev, selectedGame));
    }
  }

  // Restore local draft on mount
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed.teamName) setTeamName(parsed.teamName);
        if (parsed.teamTag) setTeamTag(parsed.teamTag);
        if (parsed.collegeId) setCollegeId(parsed.collegeId);
        if (parsed.gameId) setGameId(parsed.gameId);
        if (Array.isArray(parsed.players) && parsed.players.length > 0) {
          const targetGame = games.find((g) => g.id === parsed.gameId) ?? games[0];
          setPlayers(syncRosterToGame(parsed.players, targetGame));
        }
        if (parsed.teamId) setTeamId(parsed.teamId);
      } catch {
        // Ignore corrupt local draft
      }
    });
    return () => {
      cancelled = true;
    };
  }, [games]);

  // Restore database draft if captain already has an active session
  useEffect(() => {
    if (!initialVerifiedEmail) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/register/draft");
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!data.team || cancelled) return;
        const hasLocalTeam = (() => {
          try {
            const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
            if (!raw) return false;
            const parsed = JSON.parse(raw);
            return Boolean(parsed?.teamName?.trim());
          } catch {
            return false;
          }
        })();
        if (!hasLocalTeam) {
          setTeamId(data.team.id);
          setTeamName(data.team.name ?? "");
          setTeamTag(data.team.tag ?? "");
          if (data.team.college_id) setCollegeId(data.team.college_id);
          if (data.team.game_id) setGameId(data.team.game_id);
          setConsent(Boolean(data.team.consent_accepted));
          if (Array.isArray(data.players) && data.players.length > 0) {
            setPlayers(
              data.players.map((p: PlayerInput) => ({
                is_captain: Boolean(p.is_captain),
                is_substitute: Boolean(p.is_substitute),
                full_name: p.full_name ?? "",
                ingame_name: p.ingame_name ?? "",
                ingame_id: p.ingame_id ?? "",
                phone: p.phone ?? "",
                email: p.email ?? "",
                id_doc_url: p.id_doc_url ?? null,
              }))
            );
          }
          if (typeof data.team.draft_step === "number") {
            setStep(Math.min(4, Math.max(1, data.team.draft_step)));
          }
        }
      } catch {
        // Ignore network errors while restoring draft
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialVerifiedEmail]);

  // Persist local draft
  useEffect(() => {
    try {
      localStorage.setItem(
        LOCAL_DRAFT_KEY,
        JSON.stringify({ teamId, teamName, teamTag, collegeId, gameId, players })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [teamId, teamName, teamTag, collegeId, gameId, players]);

  // Live uniqueness & one-team-per-college-per-game check
  useEffect(() => {
    if (!collegeId || !gameId) return;
    const timer = setTimeout(async () => {
      setChecking(true);
      try {
        const params = new URLSearchParams({
          name: teamName,
          collegeId,
          gameId,
          ...(teamId ? { excludeTeamId: teamId } : {}),
        });
        const res = await fetch(`/api/register/check?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          setAvailability(data);
        }
      } finally {
        setChecking(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [teamName, collegeId, gameId, teamId]);

  // Sync captain email default lazily via input value without an effect

  const autosaveToDatabase = async (nextStep: number) => {
    if (!verifiedEmail || !teamName.trim() || !collegeId || !gameId) return;
    setSavingDraft(true);
    try {
      const res = await fetch("/api/register/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          name: teamName,
          tag: teamTag,
          collegeId,
          gameId,
          draftStep: nextStep,
          consentAccepted: consent,
          players,
          submitFinal: false,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.team?.id) setTeamId(data.team.id);
      } else {
        const data = await res.json().catch(() => ({}));
        if (res.status === 403 && players.some((p) => p.id_doc_url)) {
          setPlayers((prev) => prev.map((p) => ({ ...p, id_doc_url: null })));
          setDocMeta({});
          pushToast({
            type: "error",
            title: "Previous ID uploads cleared",
            description:
              data.error ?? "Please re-upload College IDs using this verified captain session.",
          });
        }
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handleNext = async () => {
    setStepError(null);
    if (step === 1) {
      if (teamName.trim().length < 3) {
        setStepError("Team name must be at least 3 characters.");
        return;
      }
      if (availability.nameTaken) {
        setStepError("That team name is already registered in this game.");
        return;
      }
      if (availability.collegeSlotTaken) {
        setStepError(
          `${selectedCollege?.short_code} already has an active squad (${availability.conflictTeamName}) in ${selectedGame?.name}.`
        );
        return;
      }
      await autosaveToDatabase(2);
      setStep(2);
      return;
    }

    if (step === 2 && selectedGame) {
      const errs = validateRosterForGame(selectedGame, players, false);
      if (errs.length > 0) {
        setStepError(errs[0]);
        return;
      }
      await autosaveToDatabase(3);
      setStep(3);
      return;
    }

    if (step === 3 && selectedGame) {
      if (!verifiedEmail) {
        setStepError("Verify captain email via OTP before continuing.");
        return;
      }
      const errs = validateRosterForGame(selectedGame, players, true);
      if (errs.length > 0) {
        setStepError(errs[0]);
        return;
      }
      if (!consent) {
        setStepError("Accept the tournament rules and data use consent.");
        return;
      }
      await autosaveToDatabase(4);
      setStep(4);
    }
  };

  const handleUploadFile = async (playerIdx: number, file: File, previewUrl?: string) => {
    if (!verifiedEmail) {
      pushToast({
        type: "error",
        title: "Verify captain email first",
        description: "Complete the 6-digit OTP verification above before uploading College IDs.",
      });
      return;
    }
    const form = new FormData();
    form.append("file", file);
    form.append("bucket", "player-ids");
    const res = await fetch("/api/upload", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      pushToast({
        type: "error",
        title: "Upload failed",
        description: data.error ?? "Could not upload College ID.",
      });
      return;
    }

    setPlayers((prev) =>
      prev.map((p, i) => (i === playerIdx ? { ...p, id_doc_url: data.url } : p))
    );
    setDocMeta((prev) => ({
      ...prev,
      [playerIdx]: {
        name: file.name,
        size: file.size,
        type: file.type,
        previewUrl,
      },
    }));
    pushToast({ type: "success", title: "College ID uploaded" });
  };

  const handleBatchUpload = async (file: File, previewUrl?: string) => {
    if (!verifiedEmail) {
      pushToast({
        type: "error",
        title: "Verify captain email first",
        description: "Complete the 6-digit OTP verification above before uploading College IDs.",
      });
      return;
    }
    const form = new FormData();
    form.append("file", file);
    form.append("bucket", "player-ids");
    const res = await fetch("/api/upload", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      pushToast({
        type: "error",
        title: "Batch upload failed",
        description: data.error,
      });
      return;
    }
    setPlayers((prev) => prev.map((p) => ({ ...p, id_doc_url: data.url })));
    const nextMeta: Record<number, UploadedFileMeta> = {};
    players.forEach((_, i) => {
      nextMeta[i] = {
        name: file.name,
        size: file.size,
        type: file.type,
        previewUrl,
      };
    });
    setDocMeta(nextMeta);
    pushToast({
      type: "success",
      title: "Batch ID document applied to all players",
    });
  };

  const sendOtp = async () => {
    setStepError(null);
    setOtpLoading(true);
    try {
      const targetEmail = otpEmail || players[0]?.email || "";
      const res = await fetch("/api/auth/captain-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", email: targetEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStepError(data.error ?? "Failed to send OTP.");
        return;
      }
      setOtpSent(true);
      if (data.localDevHint) setOtpHint(data.localDevHint);
      pushToast({ type: "info", title: `OTP sent to ${targetEmail}` });
    } finally {
      setOtpLoading(false);
    }
  };

  const verifyOtp = async () => {
    setStepError(null);
    setOtpLoading(true);
    try {
      const targetEmail = otpEmail || players[0]?.email || "";
      const res = await fetch("/api/auth/captain-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          email: targetEmail,
          code: otpCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStepError(data.error ?? "Invalid OTP.");
        return;
      }
      setVerifiedEmail(targetEmail);
      pushToast({ type: "success", title: "Captain email verified" });
      await autosaveToDatabase(3);
    } finally {
      setOtpLoading(false);
    }
  };

  const handleFinalSubmit = async () => {
    setStepError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/register/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          name: teamName,
          tag: teamTag,
          collegeId,
          gameId,
          draftStep: 4,
          consentAccepted: consent,
          players,
          submitFinal: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStepError(data.error ?? "Submission failed.");
        return;
      }
      localStorage.removeItem(LOCAL_DRAFT_KEY);
      pushToast({
        type: "success",
        title: "Squad registration submitted",
        description: "Confirmation email dispatched to captain.",
      });
      router.push(`/status/${data.team.id}`);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const updatePlayer = (idx: number, field: keyof PlayerInput, value: string) => {
    setPlayers((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p))
    );
  };

  const subsCount = players.filter((p) => p.is_substitute).length;
  const canAddSub = selectedGame && subsCount < selectedGame.subs_allowed;

  return (
    <div className="flex flex-col gap-8">
      <Stepper
        steps={STEPS}
        currentStep={step}
        onSelectStep={(s) => setStep(s)}
      />

      {stepError && (
        <div
          role="alert"
          className="bg-[var(--surface)] border border-[var(--danger)] rounded-[var(--radius-sm)] p-4 flex items-center gap-3 text-[14px] text-[var(--danger)]"
        >
          <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{stepError}</span>
        </div>
      )}

      {/* STEP 1: TEAM */}
      {step === 1 && (
        <Card className="flex flex-col gap-6">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
            <div>
              <p className="label-caps text-[var(--accent)]">STEP 01</p>
              <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
                TEAM IDENTITY & DIVISION
              </h2>
            </div>
            <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
              {checking ? "CHECKING..." : "LIVE VALIDATION"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Select
              label="College (Ahmedabad Invited)"
              required
              value={collegeId}
              onChange={(e) => setCollegeId(e.target.value)}
              options={colleges.map((c) => ({
                value: c.id,
                label: `${c.short_code} — ${c.name}`,
              }))}
              error={
                availability.collegeSlotTaken
                  ? `${selectedCollege?.short_code} already registered ${availability.conflictTeamName} in ${selectedGame?.name}.`
                  : undefined
              }
            />

            <Select
              label="Game Title"
              required
              value={gameId}
              onChange={(e) => setGameId(e.target.value)}
              options={games.map((g) => ({
                value: g.id,
                label: `${g.name} (${g.team_size}v${g.team_size} + ${g.subs_allowed} Sub)`,
              }))}
            />

            <Input
              label="Squad Name"
              required
              placeholder="e.g. NIRMA APEX"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              error={
                availability.nameTaken
                  ? "This team name is already taken in this game."
                  : undefined
              }
              helperText="Must be unique within the selected game."
            />

            <Input
              label="3-4 Letter Tag"
              placeholder="e.g. NRM"
              maxLength={5}
              value={teamTag}
              onChange={(e) => setTeamTag(e.target.value.toUpperCase())}
              helperText="Displayed on live match scoreboards."
            />
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[var(--border)]">
            <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
              1 SQUAD PER COLLEGE PER GAME
            </span>
            <Button onClick={handleNext}>Continue to Roster</Button>
          </div>
        </Card>
      )}

      {/* STEP 2: PLAYERS */}
      {step === 2 && selectedGame && (
        <Card className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <p className="label-caps text-[var(--accent)]">STEP 02</p>
              <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
                ROSTER ({selectedGame.team_size} STARTERS + UP TO{" "}
                {selectedGame.subs_allowed} SUB)
              </h2>
            </div>
            {canAddSub && (
              <Button
                variant="secondary"
                onClick={() =>
                  setPlayers((prev) => [...prev, createBlankPlayer(false, true)])
                }
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                Add Substitute
              </Button>
            )}
          </div>

          <div className="flex flex-col gap-6">
            {players.map((p, idx) => (
              <div
                key={idx}
                className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] p-5 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <span className="font-mono-tabular text-[13px] font-medium text-[var(--accent)]">
                    {p.is_captain
                      ? "PLAYER 01 // TEAM CAPTAIN"
                      : p.is_substitute
                      ? `SUBSTITUTE // SLOT ${idx + 1}`
                      : `STARTER // SLOT ${String(idx + 1).padStart(2, "0")}`}
                  </span>
                  {p.is_substitute && (
                    <button
                      type="button"
                      onClick={() =>
                        setPlayers((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-[var(--danger)] hover:underline label-caps inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <Input
                    label="Full Name"
                    required
                    value={p.full_name}
                    onChange={(e) => updatePlayer(idx, "full_name", e.target.value)}
                  />
                  <Input
                    label="In-Game Name (IGN)"
                    required
                    value={p.ingame_name}
                    onChange={(e) =>
                      updatePlayer(idx, "ingame_name", e.target.value)
                    }
                  />
                  <Input
                    label="In-Game ID / Riot / Steam"
                    required
                    value={p.ingame_id}
                    onChange={(e) => updatePlayer(idx, "ingame_id", e.target.value)}
                  />
                  <Input
                    label="Phone (WhatsApp)"
                    type="tel"
                    required
                    placeholder="+91 98250 00000"
                    value={p.phone}
                    onChange={(e) => updatePlayer(idx, "phone", e.target.value)}
                  />
                  <Input
                    label="Email / Gmail"
                    type="email"
                    required
                    value={p.email}
                    onChange={(e) => updatePlayer(idx, "email", e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[var(--border)]">
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button onClick={handleNext} loading={savingDraft}>
              Continue to Verification
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 3: VERIFICATION */}
      {step === 3 && (
        <Card className="flex flex-col gap-6">
          <div className="border-b border-[var(--border)] pb-4">
            <p className="label-caps text-[var(--accent)]">STEP 03</p>
            <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
              COLLEGE ID UPLOADS & CAPTAIN OTP
            </h2>
          </div>

          {/* Captain Email OTP Block */}
          <div className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="label-caps text-[var(--text)]">
                CAPTAIN EMAIL OTP VERIFICATION
              </span>
              {verifiedEmail && (
                <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[12px] text-[var(--accent)]">
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                  VERIFIED: {verifiedEmail}
                </span>
              )}
            </div>

            {!verifiedEmail && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <Input
                  label="Captain Email / Gmail (Personal or College)"
                  type="email"
                  value={otpEmail || players[0]?.email || ""}
                  onChange={(e) => setOtpEmail(e.target.value)}
                />
                {otpSent ? (
                  <>
                    <Input
                      label="6-Digit OTP"
                      inputMode="numeric"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      helperText={otpHint ?? "Enter the 6-digit OTP."}
                    />
                    <Button onClick={verifyOtp} loading={otpLoading}>
                      Verify OTP
                    </Button>
                  </>
                ) : (
                  <Button onClick={sendOtp} loading={otpLoading}>
                    <KeyRound className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                    Send Verification OTP
                  </Button>
                )}
              </div>
            )}
          </div>

          {!verifiedEmail && (
            <div
              role="status"
              className="bg-[var(--surface-2)] border border-[var(--warning)] rounded-[var(--radius-sm)] p-4 flex items-center gap-3 text-[13px] text-[var(--warning)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>
                Verify your captain email via OTP above to unlock College ID uploads and cloud draft autosave.
              </span>
            </div>
          )}

          {/* Batch Upload Option */}
          <div className="bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius-sm)] p-4">
            <FileUploader
              label="Optional: Upload Combined College ID Sheet (Applies to All Players)"
              helperText="Upload 1 merged PDF or ID sheet (max 5MB) to attach to all players, or upload individually below."
              disabled={!verifiedEmail}
              onFileSelect={(file, preview) => handleBatchUpload(file, preview)}
            />
          </div>

          {/* Per-Player ID Uploaders */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {players.map((p, idx) => (
              <div
                key={idx}
                className="bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[14px] text-[var(--text)]">
                    {p.full_name || `Player ${idx + 1}`}
                  </span>
                  <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                    {p.ingame_name || "NO IGN"}
                  </span>
                </div>
                <FileUploader
                  label="College ID Card"
                  disabled={!verifiedEmail}
                  value={
                    docMeta[idx] ??
                    (p.id_doc_url
                      ? { name: "Uploaded College ID", size: 102400, type: "image/png" }
                      : null)
                  }
                  onFileSelect={(file, preview) =>
                    handleUploadFile(idx, file, preview)
                  }
                  onRemove={() => {
                    setPlayers((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, id_doc_url: null } : x))
                    );
                    setDocMeta((prev) => {
                      const next = { ...prev };
                      delete next[idx];
                      return next;
                    });
                  }}
                />
              </div>
            ))}
          </div>

          {/* Consent */}
          <label className="flex items-start gap-3 p-4 border border-[var(--border)] bg-[var(--bg)] rounded-[var(--radius-sm)] cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 w-5 h-5 accent-[var(--accent)] shrink-0"
            />
            <span className="text-[14px] text-[var(--text)]">
              I confirm all listed players are currently enrolled at{" "}
              <strong>{selectedCollege?.name}</strong>, consent to tournament ID
              verification, and accept the official rules & anti-cheat policy.
            </span>
          </label>

          <div className="flex items-center justify-between pt-4 border-t border-[var(--border)]">
            <Button variant="secondary" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button onClick={handleNext} loading={savingDraft}>
              Review Registration
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 4: REVIEW & SUBMIT */}
      {step === 4 && (
        <Card className="flex flex-col gap-6">
          <div className="border-b border-[var(--border)] pb-4">
            <p className="label-caps text-[var(--accent)]">STEP 04</p>
            <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
              REVIEW & SUBMIT SQUAD
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[var(--bg)] border border-[var(--border)] p-5 rounded-[var(--radius-sm)]">
            <div>
              <span className="label-caps text-[var(--muted)]">SQUAD NAME</span>
              <p className="font-display text-[26px] text-[var(--text)] mt-1">
                {teamName} [{teamTag || selectedCollege?.short_code}]
              </p>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="label-caps text-[var(--accent)] underline mt-2 cursor-pointer"
              >
                Edit Team
              </button>
            </div>
            <div>
              <span className="label-caps text-[var(--muted)]">COLLEGE</span>
              <p className="text-[15px] text-[var(--text)] mt-1">
                {selectedCollege?.name}
              </p>
            </div>
            <div>
              <span className="label-caps text-[var(--muted)]">GAME TITLE</span>
              <p className="text-[15px] text-[var(--text)] mt-1">
                {selectedGame?.name}
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="label-caps text-[var(--muted)]">
                ROSTER ({players.length} PLAYERS)
              </span>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="label-caps text-[var(--accent)] underline cursor-pointer"
              >
                Edit Players
              </button>
            </div>
            <div className="border border-[var(--border)] divide-y divide-[var(--border)] rounded-[var(--radius-sm)] bg-[var(--bg)]">
              {players.map((p, idx) => (
                <div
                  key={idx}
                  className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]"
                >
                  <div>
                    <span className="font-semibold text-[var(--text)]">
                      {p.full_name}
                    </span>
                    <span className="font-mono-tabular text-[12px] text-[var(--muted)] ml-3">
                      {p.ingame_name} ({p.ingame_id})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono-tabular text-[12px]">
                    <span className="text-[var(--muted)]">{p.email}</span>
                    <span className="text-[var(--accent)]">
                      {p.id_doc_url ? "ID ATTACHED" : "MISSING ID"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-[var(--border)]">
            <Button variant="secondary" onClick={() => setStep(3)}>
              Back
            </Button>
            <Button onClick={handleFinalSubmit} loading={submitting}>
              Submit Official Registration
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
