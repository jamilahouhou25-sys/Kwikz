import React from "react";
import { QuizClient } from "@/components/quiz/QuizClient";

export default async function QuizPage({
  searchParams,
}: {
  searchParams: Promise<{ resume?: string; fresh?: string }>;
}) {
  const query = await searchParams;
  return (
    <QuizClient
      resumeFlag={query.resume === "1"}
      freshFlag={query.fresh === "1"}
    />
  );
}
