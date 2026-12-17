'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { AssistantLine } from '@/domain/assistant';

/** Delay between revealed words, in milliseconds (AGENT.md Section 21.8). */
export const TYPEWRITER_INTERVAL_MS = 35;

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export interface TypewriterState {
  /** The lines revealed so far; lines with no revealed words are omitted. */
  lines: AssistantLine[];
  /** True once every word of every line has been revealed. */
  isComplete: boolean;
  /** Resets the reveal to the beginning and streams again. */
  restart: () => void;
}

interface RevealState {
  key: string;
  count: number;
}

function splitWords(text: string): string[] {
  return text
    .split(/\s+/)
    .map((word) => word.trim())
    .filter((word) => word.length > 0);
}

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  if (typeof mediaQuery.addEventListener !== 'function') {
    return () => undefined;
  }
  mediaQuery.addEventListener('change', onStoreChange);
  return () => {
    if (typeof mediaQuery.removeEventListener === 'function') {
      mediaQuery.removeEventListener('change', onStoreChange);
    }
  };
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

/**
 * Reveals assistant lines one word at a time, every 35 ms, across all lines in order.
 *
 * - When `enabled` is false or the user prefers reduced motion, every line is returned
 *   complete immediately (no timer is started).
 * - SSR-safe: the first render exposes no visible words on both server and client, so
 *   hydration matches (prefers-reduced-motion is read through useSyncExternalStore);
 *   the full text should be rendered separately for assistive technology.
 * - Changing the lines (content) or calling `restart()` cancels any timer and starts over.
 * - Any interval is cleaned up on unmount, restart, or content change.
 */
export function useTypewriter(lines: AssistantLine[], enabled = true): TypewriterState {
  const wordsByLine = useMemo(() => lines.map((line) => splitWords(line.text)), [lines]);
  const totalWords = useMemo(
    () => wordsByLine.reduce((sum, words) => sum + words.length, 0),
    [wordsByLine],
  );
  const linesKey = useMemo(
    () => lines.map((line) => `${line.id}\u0000${line.text}`).join('\u0001'),
    [lines],
  );
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
  const shouldStream = enabled && !reducedMotion && totalWords > 0;
  const runKey = `${linesKey}\u0002${reducedMotion ? 'reduced' : 'motion'}\u0002${enabled ? 'on' : 'off'}`;

  const [reveal, setReveal] = useState<RevealState>({ key: runKey, count: 0 });
  const [restartToken, setRestartToken] = useState(0);

  const restart = useCallback(() => {
    setReveal({ key: runKey, count: 0 });
    setRestartToken((token) => token + 1);
  }, [runKey]);

  useEffect(() => {
    if (!shouldStream || typeof window === 'undefined') {
      return;
    }

    let revealed = 0;
    const timer = window.setInterval(() => {
      revealed += 1;
      setReveal({ key: runKey, count: revealed });
      if (revealed >= totalWords) {
        window.clearInterval(timer);
      }
    }, TYPEWRITER_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [restartToken, runKey, shouldStream, totalWords]);

  const visibleWordCount = shouldStream ? (reveal.key === runKey ? reveal.count : 0) : totalWords;

  const visibleLines = useMemo(() => {
    const result: AssistantLine[] = [];
    let offset = 0;

    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const words = wordsByLine[index] ?? [];
      if (!line) {
        continue;
      }

      const revealedForLine = Math.min(Math.max(visibleWordCount - offset, 0), words.length);
      offset += words.length;

      if (revealedForLine === 0) {
        continue;
      }

      result.push({
        id: line.id,
        text:
          revealedForLine === words.length ? line.text : words.slice(0, revealedForLine).join(' '),
      });
    }

    return result;
  }, [lines, visibleWordCount, wordsByLine]);

  return {
    lines: visibleLines,
    isComplete: visibleWordCount >= totalWords,
    restart,
  };
}
