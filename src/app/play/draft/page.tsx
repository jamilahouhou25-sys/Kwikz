import React from "react";
import { DraftClient } from "@/components/draft/DraftClient";

export default async function DraftPage({
  searchParams,
}: {
  searchParams: Promise<{ resume?: string; fresh?: string }>;
}) {
  const query = await searchParams;
  return (
    <DraftClient
      resumeFlag={query.resume === "1"}
      freshFlag={query.fresh === "1"}
    />
  );
}
