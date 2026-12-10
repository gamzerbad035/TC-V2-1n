"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
export function PrintReceipt() {
  const [width, setWidth] = useState("80mm");
  return (
    <>
      <style>
        {"@media print{@page{size:" +
          (width === "A4" ? "A4" : "auto") +
          ";margin:0} #business-receipt{width:" +
          (width === "A4" ? "190mm" : width) +
          ";max-width:100%;padding:3mm;margin:0;color:black;box-shadow:none} #business-receipt nav{display:none}}"}
      </style>
      <nav className="flex items-center gap-3">
        <label>
          Paper{" "}
          <select value={width} onChange={(e) => setWidth(e.target.value)}>
            {["58mm", "80mm", "A4"].map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </label>
        <Button onClick={() => window.print()}>Print / Save PDF</Button>
      </nav>
    </>
  );
}
