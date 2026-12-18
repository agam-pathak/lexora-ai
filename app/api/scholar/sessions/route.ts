import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { getUserSessions } from "@/lib/scholar/db";
import {
  EXAM_CATEGORIES,
  SESSION_STATUSES,
  type ExamCategory,
  type SessionStatus,
} from "@/lib/scholar/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { error: "Authentication is required." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const examTypeParam = searchParams.get("examType");
    const statusParam = searchParams.get("status");
    const limitParam = Number(searchParams.get("limit") ?? "10");

    let examType: ExamCategory | undefined;
    if (examTypeParam) {
      if (!EXAM_CATEGORIES.includes(examTypeParam as ExamCategory)) {
        return NextResponse.json(
          { error: "Invalid examType query parameter." },
          { status: 400 },
        );
      }
      examType = examTypeParam as ExamCategory;
    }

    let status: SessionStatus | undefined;
    if (statusParam) {
      if (!SESSION_STATUSES.includes(statusParam as SessionStatus)) {
        return NextResponse.json(
          { error: "Invalid status query parameter." },
          { status: 400 },
        );
      }
      status = statusParam as SessionStatus;
    }

    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(Math.trunc(limitParam), 1), 30)
      : 10;

    const sessions = await getUserSessions(
      session.userId,
      examType,
      limit,
      status,
    );

    return NextResponse.json({ sessions }, { status: 200 });
  } catch (error) {
    console.error("Scholar sessions list route error:", error);

    return NextResponse.json(
      { error: "Sessions could not be fetched." },
      { status: 500 },
    );
  }
}
