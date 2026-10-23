export function TestWallet({
  data,
  unavailable = false,
}: {
  data: {
    balance: number;
    entries: {
      reference: string;
      amount: number;
      provider_fee: number;
      credited_amount: number;
    }[];
  } | null;
  unavailable?: boolean;
}) {
  return (
    <section
      aria-label="Test wallet"
      className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-950"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Test wallet balance</p>
          <p className="mt-1 text-3xl font-bold">
            {unavailable
              ? "Unavailable"
              : new Intl.NumberFormat("en-NG", {
                  style: "currency",
                  currency: "NGN",
                }).format(Number(data?.balance || 0))}
          </p>
        </div>
        <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-semibold">
          TEST FUNDS
        </span>
      </div>
      <p className="mt-2 text-xs">
        Verified test deposits appear here after Paystack’s reported fee. Test
        funds are separate from live funds and cannot be paid out.
      </p>
      {unavailable && (
        <p role="alert" className="mt-2 text-sm">
          Test wallet records could not be loaded. Refresh to retry.
        </p>
      )}
      {!!data?.entries?.length && (
        <div className="mt-4 space-y-2">
          {data.entries.map((entry) => (
            <div
              key={entry.reference}
              className="rounded-lg border border-amber-200 bg-white/60 p-3 text-sm"
            >
              <p className="font-medium">
                Test deposit verified · +₦
                {Number(entry.credited_amount).toLocaleString("en-NG", {
                  minimumFractionDigits: 2,
                })}
              </p>
              <p className="mt-1 break-all font-mono text-xs">
                {entry.reference}
              </p>
              <p className="mt-1 text-xs">
                Deposit ₦{Number(entry.amount).toLocaleString("en-NG")} · Fee ₦
                {Number(entry.provider_fee).toLocaleString("en-NG")}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
