"use client";
import { useActionPassword } from "./use-action-password";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function AutomaticSavings({
  kind,
  target,
  name,
  allowedFrequency,
  onUpdate,
}: {
  kind: "goal" | "programme";
  target: string;
  name: string;
  allowedFrequency?: string;
  onUpdate?: () => void;
}) {
  const { requestPassword, passwordDialog } = useActionPassword();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [schedule, setSchedule] = useState<any>(null),
    [attempts, setAttempts] = useState<any[]>([]),
    [loaded, setLoaded] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [amount, setAmount] = useState(""),
    [frequency, setFrequency] = useState("monthly"),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [consent, setConsent] = useState(false);
  async function load() {
    setBusy(true);
    setError("");
    setLoaded(false);
    try {
      const r = await fetch(
        `/api/member/savings-schedules?kind=${kind}&target=${target}`,
        { cache: "no-store" },
      );
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      setSchedule(d.schedule);
      setAttempts(d.attempts);
      setAmount(d.schedule?.amount ? String(d.schedule.amount) : "");
      setFrequency(allowedFrequency || d.schedule?.frequency || "monthly");
      setStart(d.schedule?.start_date || today());
      setEnd(d.schedule?.end_date || "");
      setConsent(false);
      setLoaded(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Schedule unavailable");
    } finally {
      setBusy(false);
    }
  }
  async function save(pause = false) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const password = pause
        ? null
        : await requestPassword("Authorize this automatic savings schedule.");
      if (!pause && !password) return;
      const r = await fetch("/api/member/savings-schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          pause
            ? { action: "pause", id: schedule.id }
            : {
                password,
                kind,
                target,
                amount: Number(amount),
                frequency,
                start,
                end: end || null,
                consent,
              },
        ),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      await load();
      setNotice(
        pause
          ? "Automatic savings paused."
          : "Automatic savings authorized. Your schedule is processed daily.",
      );
      onUpdate?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Schedule could not be saved");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {passwordDialog}
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setOpen(true);
          setNotice("");
          void load();
        }}
      >
        Auto-debit settings
      </Button>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Automatic savings</DialogTitle>
            <DialogDescription>
              {name} · Authorize transfers from your wallet. No bank card will
              be charged. Dates use Africa/Lagos time.
            </DialogDescription>
          </DialogHeader>
          {busy && !loaded && (
            <p role="status" className="text-sm">
              Loading schedule…
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-sm text-emerald-700">
              {notice}
            </p>
          )}
          {!loaded && !busy && (
            <Button variant="outline" onClick={load}>
              Retry
            </Button>
          )}
          {loaded && (
            <>
              <div className="rounded-lg bg-muted/40 p-3 text-sm">
                {schedule ? (
                  <>
                    <p>
                      Status: <strong>{schedule.status}</strong>
                    </p>
                    <p>
                      Next scheduled date:{" "}
                      {schedule.status === "active"
                        ? schedule.next_run_date
                        : "Not scheduled"}
                    </p>
                    {schedule.last_result && (
                      <p>
                        Last result: {schedule.last_result.replaceAll("_", " ")}
                      </p>
                    )}
                  </>
                ) : (
                  <p>No automatic deductions are authorized.</p>
                )}
              </div>
              <Label htmlFor={`schedule-amount-${target}`}>Amount (NGN)</Label>
              <Input
                id={`schedule-amount-${target}`}
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={busy}
              />
              <Label htmlFor={`schedule-frequency-${target}`}>Frequency</Label>
              <select
                id={`schedule-frequency-${target}`}
                className="rounded-md border bg-background p-2 text-sm"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                disabled={busy || !!allowedFrequency}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor={`schedule-start-${target}`}>Start date</Label>
                  <Input
                    id={`schedule-start-${target}`}
                    type="date"
                    min={
                      schedule?.start_date && schedule.start_date < today()
                        ? schedule.start_date
                        : today()
                    }
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                    disabled={busy}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`schedule-end-${target}`}>
                    End date (optional)
                  </Label>
                  <Input
                    id={`schedule-end-${target}`}
                    type="date"
                    min={start || today()}
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                    disabled={busy}
                  />
                </div>
              </div>
              <p className="text-xs leading-5 text-muted-foreground">
                Runs once on each due date during daily processing. Insufficient
                funds are skipped without overdrawing or collecting missed
                instalments later. Deductions stop at the target or end date.
                Monthly schedules retain the chosen day, using the last day of
                shorter months.
              </p>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  disabled={busy}
                />
                <span>
                  I authorize these wallet deductions for this savings goal or
                  programme. I can pause them here.
                </span>
              </label>
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={
                    busy ||
                    !consent ||
                    !Number.isFinite(Number(amount)) ||
                    Number(amount) <= 0 ||
                    !start
                  }
                  onClick={() => void save()}
                >
                  {busy ? "Saving…" : "Authorize schedule"}
                </Button>
                {schedule?.status === "active" && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void save(true)}
                  >
                    Pause deductions
                  </Button>
                )}
              </div>
              {attempts.length > 0 && (
                <details className="border-t pt-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    Recent scheduled payments
                  </summary>
                  <div className="mt-3 space-y-2">
                    {attempts.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-lg bg-muted/30 p-3 text-xs"
                      >
                        <p>
                          {a.scheduled_for} · NGN{" "}
                          {Number(a.amount).toLocaleString("en-NG", {
                            minimumFractionDigits: 2,
                          })}{" "}
                          · {a.status}
                        </p>
                        {a.reason && (
                          <p className="mt-1 text-muted-foreground">
                            {a.reason.replaceAll("_", " ")}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
