"use client";
import useSWR from "swr";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
async function fetchAccount(url: string) {
  const r = await fetch(url);
  const d = await r.json();
  if (!r.ok) throw Error(d.error);
  return d;
}
export function CooperativeBankTransfer({
  memberCode,
}: {
  memberCode: string;
}) {
  const { data, error, mutate, isLoading } = useSWR(
    "/api/member/cooperative-account",
    fetchAccount,
    { refreshInterval: 60000 },
  );
  const [message, setMessage] = useState("");
  const a = data?.account;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pay by bank transfer</CardTitle>
        <CardDescription>
          Send funds to your cooperative, then have the verified transfer
          assigned to your member wallet.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <div>
            <p className="text-sm">Receiving account could not be loaded.</p>
            <Button type="button" variant="outline" onClick={() => mutate()}>
              Try again
            </Button>
          </div>
        ) : isLoading ? (
          <p className="text-sm">Loading account…</p>
        ) : a ? (
          <>
            <Badge variant={a.mode === "live" ? "default" : "secondary"}>
              {a.mode === "live"
                ? "Live receiving account"
                : "Test account — do not send real money"}
            </Badge>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-sm text-slate-500">{a.bank_name}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tracking-wider">
                {a.account_number}
              </p>
              <p className="mt-1 text-sm">{a.account_name}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(a.account_number);
                    setMessage("Account number copied.");
                  } catch {
                    setMessage("Copy the account number displayed above.");
                  }
                }}
              >
                Copy account number
              </Button>
            </div>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>
                Check the bank and account name in your banking app before
                sending. Include your member ID <strong>{memberCode}</strong> in
                the narration.
              </li>
              <li>
                Keep the bank receipt and share the transfer reference with your
                cooperative’s finance administrator.
              </li>
              <li>
                Your administrator matches the verified payment and credits your
                member wallet. The credited amount is the amount received less
                Paystack’s reported processing fee.
              </li>
              <li>
                After the wallet credit appears, use the savings, contribution
                or loan repayment action to choose what the money pays for. A
                transfer alone does not repay a loan or fund a programme.
              </li>
            </ol>
          </>
        ) : (
          <p className="text-sm text-slate-600">
            Your cooperative has not generated its receiving account yet. Ask
            your administrator to set it up in Wallet or Payment settings.
          </p>
        )}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
