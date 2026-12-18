import { NextResponse } from "next/server";
import { z } from "zod";

import { getSession } from "@/lib/auth";
import {
  abandonSession,
  getSession as getScholarSession,
  getSessionQuestions,
} from "@/lib/scholar/db";
import type { ScholarSessionDetailResponse } from "@/lib/scholar/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{
    sessionId: string;
  }>;
};

const SessionIdSchema = z.string().uuid();
const PatchSessionSchema = z.object({
  action: z.literal("abandon"),
});

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { error: "Authentication is required." },
        { status: 401 },
      );
    }

    const { sessionId } = await params;
    if (!SessionIdSchema.safeParse(sessionId).success) {
      return NextResponse.json(
        { error: "Invalid session ID." },
        { status: 400 },
      );
    }

    const mockSession = await getScholarSession(session.userId, sessionId);

    if (!mockSession) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404 },
      );
    }

    const questions = await getSessionQuestions(session.userId, sessionId);

    const response: ScholarSessionDetailResponse = {
      session: mockSession,
      questions,
    };

    return NextResponse.json(response, { status: 200 });
  } catch (error) {
    console.error("Scholar session detail route error:", error);

    return NextResponse.json(
      { error: "Session could not be loaded." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { error: "Authentication is required." },
        { status: 401 },
      );
    }

    const { sessionId } = await params;
    if (!SessionIdSchema.safeParse(sessionId).success) {
      return NextResponse.json(
        { error: "Invalid session ID." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const parseResult = PatchSessionSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        { error: "Invalid action." },
        { status: 400 },
      );
    }

    const mockSession = await getScholarSession(session.userId, sessionId);

    if (!mockSession) {
      return NextResponse.json(
        { error: "Session not found." },
        { status: 404 },
      );
    }

    if (mockSession.status !== "in_progress") {
      return NextResponse.json(
        { error: "Only in-progress sessions can be abandoned." },
        { status: 400 },
      );
    }

    const updatedSession = await abandonSession(sessionId, session.userId);
    return NextResponse.json({ session: updatedSession }, { status: 200 });
  } catch (error) {
    console.error("Scholar session update route error:", error);

    return NextResponse.json(
      { error: "Session could not be updated." },
      { status: 500 },
    );
  }
}
