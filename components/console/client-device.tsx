import { clientDevice } from "@/lib/client-device";
export function ClientDevice({ userAgent }: { userAgent?: string | null }) {
  const client = clientDevice(userAgent);
  return (
    <details className="mt-2 max-w-sm text-xs text-slate-500">
      <summary className="cursor-pointer">
        {client.browser} · {client.os} · {client.device}
      </summary>
      <p className="mt-2 break-words leading-5">
        {userAgent || "User agent not recorded"}
      </p>
      <p className="mt-1 text-[10px]">
        Reported by the browser; device identity is not verified.
      </p>
    </details>
  );
}
