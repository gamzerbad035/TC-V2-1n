"use client";
import { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
export function useActionPassword() {
  const [action, setAction] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const resolve = useRef<((password: string | null) => void) | null>(null);
  useEffect(
    () => () => {
      resolve.current?.(null);
      resolve.current = null;
    },
    [],
  );
  function finish(value: string | null) {
    const done = resolve.current;
    resolve.current = null;
    setPassword("");
    setAction(null);
    done?.(value);
  }
  function requestPassword(description: string): Promise<string | null> {
    if (resolve.current) return Promise.resolve(null);
    setPassword("");
    setAction(description);
    return new Promise((done) => {
      resolve.current = done;
    });
  }
  const passwordDialog = (
    <Dialog
      open={action !== null}
      onOpenChange={(open) => {
        if (!open) finish(null);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Confirm your action</DialogTitle>
          <DialogDescription>
            {action} Enter your current account password to continue.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (password) finish(password);
          }}
          className="space-y-5"
        >
          <div className="space-y-2">
            <Label htmlFor="action-current-password">Current password</Label>
            <Input
              id="action-current-password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              maxLength={72}
              required
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => finish(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!password}>
              Confirm and continue
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
  return { requestPassword, passwordDialog };
}
