"use client";
import { useRef, useState, type RefObject } from "react";
import { ChevronDown, MessageSquareText, Search, X } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  appendReply,
  suggestedReplies,
  type ReplyAudience,
} from "@/lib/support-replies";

export function SuggestedReplies({
  audience,
  incoming,
  input,
  draft,
  limit,
  disabled,
  onInsert,
}: {
  audience: ReplyAudience;
  incoming: string;
  input: RefObject<HTMLTextAreaElement | null>;
  draft: string;
  limit: number;
  disabled: boolean;
  onInsert: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const inserted = useRef(false);
  const options = suggestedReplies(audience, incoming, search);
  const hasText = !!draft.trim();
  function change(value: boolean) {
    setOpen(value);
    setSearch("");
  }
  return (
    <Popover open={open && !disabled} onOpenChange={change}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className="mb-2 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:opacity-50"
        >
          <MessageSquareText size={15} aria-hidden /> Suggested replies{" "}
          <ChevronDown size={14} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={10}
        sideOffset={8}
        aria-label="Suggested replies"
        className="flex max-h-[min(28rem,var(--radix-popover-content-available-height))] w-[min(26rem,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border-slate-200 bg-white p-0 text-slate-900 shadow-xl"
        onCloseAutoFocus={(e) => {
          if (!inserted.current) return;
          inserted.current = false;
          e.preventDefault();
          const el = input.current;
          if (el) {
            el.focus();
            el.setSelectionRange(el.value.length, el.value.length);
            el.scrollTop = el.scrollHeight;
          }
        }}
      >
        <div className="border-b p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Suggested replies</h3>
            <button
              type="button"
              aria-label="Close suggestions"
              onClick={() => change(false)}
              className="rounded-lg p-1.5 hover:bg-slate-100"
            >
              <X size={16} />
            </button>
          </div>
          <p className="mb-3 text-xs leading-5 text-slate-600">
            {hasText
              ? "Select a reply to add it below your draft."
              : "Select a reply to edit before sending."}
          </p>
          <label className="flex items-center gap-2 rounded-lg border bg-slate-50 px-3 focus-within:ring-2 focus-within:ring-emerald-600">
            <Search aria-hidden size={15} />
            <input
              type="search"
              aria-label="Search replies"
              placeholder="Search replies"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none"
            />
          </label>
        </div>
        <div
          key={search}
          className="min-h-0 overflow-y-auto overscroll-contain p-1.5"
        >
          {options.length === 0 && (
            <p role="status" className="p-4 text-sm text-slate-600">
              No matching replies. Try another word.
            </p>
          )}
          {options.map(({ title, body, match }, i) => {
            const next = appendReply(draft, body, limit);
            return (
              <button
                type="button"
                key={title}
                disabled={disabled || next === null}
                onClick={() => {
                  if (next === null || !input.current || input.current.disabled)
                    return;
                  inserted.current = true;
                  onInsert(next);
                  change(false);
                }}
                className="block w-full rounded-xl p-3 text-left hover:bg-emerald-50 focus-visible:bg-emerald-50 focus-visible:outline-emerald-600 disabled:opacity-60"
              >
                <span className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-800">
                  {title}
                  {i === 0 && !search && match?.test(incoming) && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px]">
                      Suggested
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-sm leading-5 text-slate-700">
                  {body}
                </span>
                {next === null && (
                  <span className="block text-xs text-amber-900">
                    Shorten your draft to add this reply.
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
