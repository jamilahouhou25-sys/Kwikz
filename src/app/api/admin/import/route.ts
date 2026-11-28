import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/server/auth-guard";
import { leagueIdSchema } from "@/lib/validation/schemas";

const MAX_IMPORT_BYTES = 512 * 1024;

const importRowSchema = z.object({
  slug: z.string().trim().min(2).max(80).optional(),
  leagueId: leagueIdSchema,
  theme: z.enum(["recent", "history"]),
  difficulty: z.coerce.number().int().min(1).max(5),
  sourceRef: z.string().trim().min(2).max(200),
  prompt_fr: z.string().trim().min(4),
  prompt_en: z.string().trim().min(4),
  prompt_ar: z.string().trim().min(4),
  explanation_fr: z.string().trim().min(4),
  explanation_en: z.string().trim().min(4),
  explanation_ar: z.string().trim().min(4),
  opt1_fr: z.string().trim().min(1),
  opt1_en: z.string().trim().min(1),
  opt1_ar: z.string().trim().min(1),
  opt2_fr: z.string().trim().min(1),
  opt2_en: z.string().trim().min(1),
  opt2_ar: z.string().trim().min(1),
  opt3_fr: z.string().trim().min(1),
  opt3_en: z.string().trim().min(1),
  opt3_ar: z.string().trim().min(1),
  opt4_fr: z.string().trim().min(1),
  opt4_en: z.string().trim().min(1),
  opt4_ar: z.string().trim().min(1),
  correctIndex: z.coerce.number().int().min(1).max(4),
});

const importRequestSchema = z.object({
  format: z.enum(["json", "csv"]),
  mode: z.enum(["preview", "commit"]),
  defaultStatus: z.enum(["draft", "published"]).default("draft"),
  content: z.string().min(2).max(MAX_IMPORT_BYTES),
});

function parseCsvRecords(csvText: string): Record<string, string>[] {
  const rows: string[][] = [];
  let currentField = "";
  let currentRow: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i]!;
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && csvText[i + 1] === "\n") i += 1;
      currentRow.push(currentField);
      if (currentRow.some((c) => c.trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }
  if (currentField !== "" || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((c) => c.trim() !== "")) rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const headers = rows[0]!.map((h) => h.trim());
  return rows.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? "").trim();
    });
    return obj;
  });
}

export async function POST(request: Request) {
  const guard = await requireAuthenticatedUser(request, {
    requireVerified: true,
    requireActive: true,
    requireAdmin: true,
  });
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  const reqParsed = importRequestSchema.safeParse(body);
  if (!reqParsed.success) {
    return NextResponse.json(
      { error: reqParsed.error.issues[0]?.message ?? "Invalid import format or size exceeded." },
      { status: 400 }
    );
  }

  const { format, mode, defaultStatus, content } = reqParsed.data;
  let rawItems: unknown[] = [];

  try {
    if (format === "json") {
      const parsedJson = JSON.parse(content) as unknown;
      if (!Array.isArray(parsedJson)) {
        return NextResponse.json({ error: "JSON root must be an array of question objects." }, { status: 400 });
      }
      rawItems = parsedJson;
    } else {
      rawItems = parseCsvRecords(content);
    }
  } catch {
    return NextResponse.json({ error: `Unable to parse ${format.toUpperCase()} content.` }, { status: 400 });
  }

  if (rawItems.length === 0 || rawItems.length > 200) {
    return NextResponse.json(
      { error: "Provide between 1 and 200 rows per import batch." },
      { status: 400 }
    );
  }

  const validRows: Array<z.infer<typeof importRowSchema>> = [];
  const errors: Array<{ row: number; message: string }> = [];
  const seenSlugs = new Set<string>();

  rawItems.forEach((item, idx) => {
    const res = importRowSchema.safeParse(item);
    if (!res.success) {
      errors.push({
        row: idx + 1,
        message: res.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      });
      return;
    }
    if (res.data.slug) {
      if (seenSlugs.has(res.data.slug)) {
        errors.push({ row: idx + 1, message: `Duplicate slug in batch: ${res.data.slug}` });
        return;
      }
      seenSlugs.add(res.data.slug);
    }
    validRows.push(res.data);
  });

  if (mode === "preview") {
    return NextResponse.json({
      totalRows: rawItems.length,
      validCount: validRows.length,
      errorCount: errors.length,
      errors: errors.slice(0, 25),
      previewSample: validRows.slice(0, 5).map((r) => ({
        slug: r.slug ?? null,
        leagueId: r.leagueId,
        theme: r.theme,
        prompt_fr: r.prompt_fr,
      })),
    });
  }

  if (errors.length > 0) {
    await guard.adminDb.from("admin_audit_logs").insert({
      admin_user_id: guard.userId,
      action: "admin:import_questions",
      target_type: "quiz_question",
      target_id: "batch",
      outcome: "rejected",
      details_json: { format, errorCount: errors.length },
    });
    return NextResponse.json(
      { error: "Fix validation errors before committing import.", errors: errors.slice(0, 20) },
      { status: 400 }
    );
  }

  let insertedCount = 0;
  for (const row of validRows) {
    const { data: q, error: qErr } = await guard.adminDb
      .from("quiz_questions")
      .insert({
        slug: row.slug || null,
        league_id: row.leagueId,
        theme: row.theme,
        difficulty: row.difficulty,
        source_ref: row.sourceRef,
        status: defaultStatus,
      })
      .select("id")
      .single();

    if (qErr || !q) continue;

    await guard.adminDb.from("quiz_question_translations").insert([
      { question_id: q.id, locale: "fr", prompt_text: row.prompt_fr, explanation_text: row.explanation_fr },
      { question_id: q.id, locale: "en", prompt_text: row.prompt_en, explanation_text: row.explanation_en },
      { question_id: q.id, locale: "ar", prompt_text: row.prompt_ar, explanation_text: row.explanation_ar },
    ]);

    const optData = [
      { order: 1, fr: row.opt1_fr, en: row.opt1_en, ar: row.opt1_ar },
      { order: 2, fr: row.opt2_fr, en: row.opt2_en, ar: row.opt2_ar },
      { order: 3, fr: row.opt3_fr, en: row.opt3_en, ar: row.opt3_ar },
      { order: 4, fr: row.opt4_fr, en: row.opt4_en, ar: row.opt4_ar },
    ];

    for (const o of optData) {
      const { data: optRow } = await guard.adminDb
        .from("quiz_options")
        .insert({
          question_id: q.id,
          option_order: o.order,
          is_correct: row.correctIndex === o.order,
        })
        .select("id")
        .single();

      if (optRow) {
        await guard.adminDb.from("quiz_option_translations").insert([
          { option_id: optRow.id, locale: "fr", option_text: o.fr },
          { option_id: optRow.id, locale: "en", option_text: o.en },
          { option_id: optRow.id, locale: "ar", option_text: o.ar },
        ]);
      }
    }
    insertedCount += 1;
  }

  await guard.adminDb.from("admin_audit_logs").insert({
    admin_user_id: guard.userId,
    action: "admin:import_questions",
    target_type: "quiz_question",
    target_id: "batch",
    outcome: "success",
    details_json: { format, insertedCount, defaultStatus },
  });

  return NextResponse.json({ ok: true, insertedCount });
}
