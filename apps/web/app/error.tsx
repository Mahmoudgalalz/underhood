"use client";
import { useEffect } from "react";
import { IncidentPage } from "@/components/shell/IncidentPage";
import { RequestId } from "./request-id";

export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => console.error(error), [error]);
  return <IncidentPage code={500} line="something under the hood failed. We've logged it." id={<RequestId digest={error.digest} />} />;
}
