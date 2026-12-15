"use client";

import { useState } from "react";
import { CheckCircle2, Circle, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { passwordSymbol } from "@/lib/utils/validation";

function PasswordField({
  confirm = false,
  value,
  onChange,
  mismatch,
}: {
  confirm?: boolean;
  value: string;
  onChange: (value: string) => void;
  mismatch?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const id = confirm ? "confirmPassword" : "password";
  const text = confirm ? "Confirm password" : "Password";
  return (
    <div className="grid min-w-0 content-start gap-2">
      <Label htmlFor={id}>{text}</Label>
      <div className="relative">
        <Input
          id={id}
          type={shown ? "text" : "password"}
          required
          autoComplete="new-password"
          spellCheck={false}
          autoCapitalize="none"
          placeholder={confirm ? "Repeat password" : "Create a password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={mismatch || undefined}
          aria-describedby={confirm ? "password-match" : "password-guidance"}
          className="pr-12"
        />
        <button
          type="button"
          aria-label={
            (shown ? "Hide " : "Show ") +
            (confirm ? "confirmed password" : "password")
          }
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-slate-500 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShown(!shown)}
        >
          {shown ? (
            <EyeOff className="size-[18px]" aria-hidden />
          ) : (
            <Eye className="size-[18px]" aria-hidden />
          )}
        </button>
      </div>
    </div>
  );
}

export function RegistrationPasswords({
  password,
  confirmation,
  onChange,
}: {
  password: string;
  confirmation: string;
  onChange: (key: string, value: string) => void;
}) {
  const checks = [
    ["8 or more characters", password.length >= 8],
    ["Uppercase letter", /[A-Z]/.test(password)],
    ["Lowercase letter", /[a-z]/.test(password)],
    ["Number", /[0-9]/.test(password)],
    ["Symbol", passwordSymbol.test(password)],
  ] as const;
  const mismatch = !!confirmation && confirmation !== password;
  return (
    <fieldset className="min-w-0 border-t pt-5">
      <legend className="sr-only">Account security</legend>
      <h3 className="mb-4 flex items-center gap-2 font-semibold">
        <LockKeyhole aria-hidden className="size-4 text-primary" />
        Account security
      </h3>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <PasswordField
          value={password}
          onChange={(v) => onChange("password", v)}
        />
        <PasswordField
          confirm
          value={confirmation}
          mismatch={mismatch}
          onChange={(v) => onChange("confirmPassword", v)}
        />
      </div>
      <p
        id="password-match"
        role="status"
        className={
          "mt-2 text-sm empty:hidden " +
          (mismatch ? "text-red-700" : "text-emerald-700")
        }
      >
        {confirmation &&
          (mismatch ? "Passwords do not match." : "Passwords match.")}
      </p>
      <div
        id="password-guidance"
        className="mt-4 rounded-xl bg-slate-50 px-4 py-3"
      >
        <p className="mb-2 text-sm font-medium">Password requirements</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
          {checks.map(([name, valid]) => {
            const Icon = valid ? CheckCircle2 : Circle;
            return (
              <li
                key={name}
                className={
                  "flex items-center gap-1.5 " +
                  (valid ? "text-emerald-700" : "text-slate-600")
                }
              >
                <Icon aria-hidden className="size-4" />
                <span className="sr-only">
                  {valid ? "Met. " : "Required. "}
                </span>
                {name}
              </li>
            );
          })}
        </ul>
      </div>
    </fieldset>
  );
}
