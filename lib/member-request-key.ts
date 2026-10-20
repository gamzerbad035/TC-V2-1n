"use client";
import { useRef } from "react";
/** Retain the same reference for an interrupted retry; a changed payload starts a new request. */
export function useMemberRequestKey() {
  const state = useRef<{ signature: string; key: string } | null>(null);
  return {
    get(payload: unknown) {
      const signature = JSON.stringify(payload);
      if (state.current?.signature !== signature)
        state.current = { signature, key: crypto.randomUUID() };
      return state.current!.key;
    },
    clear() {
      state.current = null;
    },
  };
}
