// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computeRemaining, Countdown } from "../Countdown";

const now = Date.parse("2026-12-22T10:00:00Z");
const target = new Date(now + 183845000).toISOString();
let root: Root | undefined;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(now);
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="test-root"></div>';
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = undefined;
  vi.useRealTimers();
});
const container = () => document.getElementById("test-root")!;
const component = (iso = target) => <Countdown targetIso={iso} label="Registration deadline" initialNow={now} />;

describe("Countdown rendering and hydration", () => {
  it("splits the remaining duration into days, hours, minutes and seconds", () => {
    expect(computeRemaining(target, now)).toEqual({ days: "02", hours: "03", minutes: "04", seconds: "05", expired: false });
  });
  it("clamps past and invalid dates to a stable expired state", () => {
    for (const value of [new Date(now - 1).toISOString(), new Date(now).toISOString(), "invalid"]) {
      expect(computeRemaining(value, now)).toEqual({ days: "00", hours: "00", minutes: "00", seconds: "00", expired: true });
    }
  });
  it("renders the same snapshot even when the browser clock has advanced", () => {
    const server = renderToString(component());
    vi.setSystemTime(now + 3500);
    expect(renderToString(component())).toBe(server);
  });
  it("renders deterministic placeholders without an initial server clock", () => {
    const server = renderToString(<Countdown targetIso={target} label="Deadline" />);
    vi.setSystemTime(now + 3000);
    expect(renderToString(<Countdown targetIso={target} label="Deadline" />)).toBe(server);
    expect(server).not.toContain("NaN");
    expect(server).toContain("--");
  });
  it("hydrates delayed HTML without a recoverable mismatch", async () => {
    container().innerHTML = renderToString(component());
    vi.setSystemTime(now + 3500);
    const errors: unknown[] = [];
    await act(async () => { root = hydrateRoot(container(), component(), { onRecoverableError: (error) => errors.push(error) }); });
    expect(errors).toEqual([]);
    expect(container().textContent).toContain("05");
  });
  it("updates the live seconds after hydration", async () => {
    container().innerHTML = renderToString(component());
    await act(async () => { root = hydrateRoot(container(), component()); });
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(container().textContent).toContain("04");
    expect(container().querySelector('[class*="animate-digit"]')?.textContent).toBe("02");
    const digits = container().querySelectorAll('[class*="animate-digit"]');
    expect(digits[3].textContent).toBe("04");
  });
  it("cleans up its interval when unmounted", async () => {
    await act(async () => { root = createRoot(container()); root.render(component()); });
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => { root!.unmount(); }); root = undefined;
    expect(vi.getTimerCount()).toBe(0);
  });
  it("recalculates when a changed deadline reaches the next tick", async () => {
    await act(async () => { root = createRoot(container()); root.render(component()); });
    await act(async () => { root!.render(component(new Date(now + 10000).toISOString())); });
    await act(async () => { vi.advanceTimersByTime(1000); });
    const digits = container().querySelectorAll('[class*="animate-digit"]');
    expect([...digits].map((n) => n.textContent)).toEqual(["00", "00", "00", "09"]);
  });
});
