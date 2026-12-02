"use client";
import { useEffect, useState } from "react";

/** The id to quote when reporting a problem: the error digest when there is one, else a fresh one. */
export function RequestId({ digest }: { digest?: string }) {
  const [id, setId] = useState(digest ?? "");
  useEffect(() => {
    if (!digest) setId(crypto.randomUUID().slice(0, 8));
  }, [digest]);
  return <>request {id || "…"}</>;
}
