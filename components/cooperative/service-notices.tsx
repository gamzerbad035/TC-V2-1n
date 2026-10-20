"use client";
import useSWR from "swr";
import {
  AnnouncementsFeed,
  type AnnouncementNotice,
} from "@/components/console/announcements-feed";
import { Button } from "@/components/ui/button";
interface NoticeData {
  announcements: AnnouncementNotice[];
  maintenanceNotice: string;
  failed: boolean;
}
export function ServiceNotices({
  initialData,
  organizationId,
}: {
  initialData: NoticeData;
  organizationId: string;
}) {
  const { data, error, mutate, isValidating } = useSWR<NoticeData>(
    `/api/cooperative/notices?organizationId=${encodeURIComponent(organizationId)}`,
    async (url) => {
      const response = await fetch(url, {
        cache: "no-store",
        credentials: "include",
      });
      const result = await response.json();
      if (!response.ok)
        throw Error("Service notices are temporarily unavailable");
      return result;
    },
    {
      fallbackData: initialData,
      revalidateOnMount: initialData.failed,
      shouldRetryOnError: false,
      revalidateOnFocus: true,
      refreshInterval: 60000,
    },
  );
  return (
    <>
      {(error || data?.failed) && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p>
            {isValidating
              ? "Retrying service notices…"
              : "Service notices are temporarily unavailable."}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={isValidating}
            onClick={() => mutate()}
          >
            Retry notices
          </Button>
        </div>
      )}
      <AnnouncementsFeed
        announcements={data?.announcements || []}
        maintenanceNotice={data?.maintenanceNotice}
      />
    </>
  );
}
