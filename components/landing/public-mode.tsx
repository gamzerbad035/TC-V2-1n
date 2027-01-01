"use client";
import { createContext, useContext } from "react";
const Mode = createContext<"open" | "countdown" | "maintenance">("open");
export const usePublicMode = () => useContext(Mode);
export function PublicMode({
  mode,
  children,
}: {
  mode: "open" | "countdown" | "maintenance";
  children: React.ReactNode;
}) {
  return <Mode.Provider value={mode}>{children}</Mode.Provider>;
}
