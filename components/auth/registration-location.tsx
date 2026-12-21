"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  areasFor,
  states,
  federalCapital,
  isNigeria,
} from "@/lib/nigeria-locations";

function display(name: string) {
  return name === federalCapital ? "Federal Capital Territory (FCT)" : name;
}
function searchKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function RegistrationLocation({
  id,
  country,
  state,
  value,
  onChange,
}: {
  id: "state" | "lga";
  country: string;
  state: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const local = isNigeria(country);
  const region = id === "state";
  const options = region ? states : areasFor(state);
  const council = state === federalCapital && !region;
  const label = region
    ? local
      ? "State or FCT"
      : "State or region"
    : !local
      ? "Local government area"
      : council
        ? "Area council"
        : "Local government area (LGA)";
  const placeholder = region
    ? "Select state or FCT"
    : council
      ? "Select area council"
      : "Select LGA";
  return (
    <div className="grid min-w-0 content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      {local ? (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              id={id}
              disabled={!options.length}
              className="flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-input bg-background px-3 text-left text-sm shadow-xs outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:text-muted-foreground"
            >
              <span
                className={
                  value ? "truncate" : "truncate text-muted-foreground"
                }
              >
                {value
                  ? display(value)
                  : options.length
                    ? placeholder
                    : "Select a state first"}
              </span>
              <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            aria-label={label}
            collisionPadding={12}
            className="w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-xl p-0 shadow-lg"
          >
            <Command
              label={label}
              loop
              className="h-auto [&_[cmdk-input-wrapper]]:h-11"
              filter={(item, query) => {
                const term = searchKey(query);
                const name = searchKey(display(item));
                if (item === federalCapital && "abuja".startsWith(term))
                  return 1;
                return name.startsWith(term)
                  ? 1
                  : name.includes(term)
                    ? 0.8
                    : 0;
              }}
            >
              <CommandInput
                placeholder={
                  region
                    ? "Search states or FCT"
                    : "Search in " + display(state)
                }
                autoComplete="off"
                className="text-base sm:text-sm"
              />
              <CommandList className="max-h-[min(16rem,calc(var(--radix-popover-content-available-height)-3rem))] overscroll-contain p-1">
                <CommandEmpty>No matches. Try another spelling.</CommandEmpty>
                {options.map((option) => (
                  <CommandItem
                    key={option}
                    value={option}
                    onSelect={() => {
                      onChange(option);
                      setOpen(false);
                    }}
                    className="min-h-10 cursor-pointer justify-between rounded-lg px-3 data-[selected=true]:bg-blue-50 data-[selected=true]:text-blue-900"
                  >
                    {display(option)}
                    {option === value && (
                      <Check
                        className="size-4 text-primary"
                        aria-label="Selected"
                      />
                    )}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      ) : (
        <Input
          id={id}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
