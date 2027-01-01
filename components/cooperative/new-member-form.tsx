"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
export function NewMemberForm({ org }: { org: string }) {
  const [value, edit] = useState(""),
    [review, check] = useState(false),
    [busy, wait] = useState(false),
    [info, say] = useState("");
  const list = [
    ...new Set(
      value
        .toLowerCase()
        .split(/[,;\s]+/)
        .filter(Boolean),
    ),
  ];
  async function send() {
    wait(true);
    try {
      const res = await fetch("/api/cooperative/members/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ org, emails: list, confirm: true }),
      });
      const out = await res.json();
      if (!res.ok) throw Error(out.error);
      say(
        list.length -
          out.failed.length +
          " invitation(s) accepted for delivery." +
          (out.failed.length
            ? " Unsent addresses remain below. Check before retrying."
            : ""),
      );
      edit(out.failed.join("\n"));
    } catch (e) {
      say(e instanceof Error ? e.message : "Check delivery before retrying.");
    } finally {
      wait(false);
      check(false);
    }
  }
  return (
    <section className="mt-6 grid gap-3 rounded-2xl bg-slate-50 p-5 text-sm">
      <h2 className="text-lg font-semibold">Invite by email</h2>
      <p>
        Paste an email column from your spreadsheet or enter one address per
        line. Send up to 20 individual invitations. Each person completes their
        own application before review.
      </p>
      {info && (
        <p role="status" className="font-medium text-blue-800">
          {info}
        </p>
      )}
      {review ? (
        <>
          <ul className="space-y-1 break-all">
            {list.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <Button disabled={busy} onClick={send}>
              {busy ? "Sending…" : "Send " + list.length + " invitation(s)"}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => check(false)}
            >
              Edit recipients
            </Button>
          </div>
        </>
      ) : (
        <>
          <textarea
            aria-label="Email addresses"
            className="rounded-lg border p-3"
            rows={4}
            placeholder="member@example.org"
            value={value}
            onChange={(e) => {
              edit(e.target.value);
              say("");
            }}
          />
          <Button
            className="justify-self-start"
            disabled={!list.length}
            onClick={() => {
              if (
                list.length > 20 ||
                list.some((x) => !/^\S+@\S+\.\S+$/.test(x))
              )
                return say("Enter up to 20 valid email addresses.");
              say("");
              check(true);
            }}
          >
            Review invitations
          </Button>
        </>
      )}
    </section>
  );
}
