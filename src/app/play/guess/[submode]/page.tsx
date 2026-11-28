import React from "react";
import { notFound } from "next/navigation";
import { GuessClient } from "@/components/guess/GuessClient";
import type { GuessSubmode } from "@/lib/game-engine/types";

export default async function GuessSubmodePage({
  params,
  searchParams,
}: {
  params: Promise<{ submode: string }>;
  searchParams: Promise<{ resume?: string; fresh?: string }>;
}) {
  const [{ submode }, query] = await Promise.all([params, searchParams]);
  if (submode !== "clues" && submode !== "clubs" && submode !== "photo") {
    notFound();
  }

  return (
    <GuessClient
      submode={submode as GuessSubmode}
      resumeFlag={query.resume === "1"}
      freshFlag={query.fresh === "1"}
    />
  );
}
