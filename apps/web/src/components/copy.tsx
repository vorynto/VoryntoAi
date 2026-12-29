"use client";
import { useState } from "react";
import { Button } from "./ui";
export function CopyButton({ text, children, label }: { text: string; children: string; label: string }) {
  const [state, setState] = useState<"" | "yes" | "no">("");
  return <><Button size="sm" variant="secondary" aria-label={label} onClick={() => navigator.clipboard.writeText(text).then(() => setState("yes"), () => setState("no"))}>{state === "yes" ? "Copied" : children}</Button>{state === "no" && <span role="alert" className="text-sm text-danger">Your browser blocked copying. Select the text instead.</span>}</>;
}
