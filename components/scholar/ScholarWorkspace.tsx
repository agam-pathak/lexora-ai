"use client";

import { useState, useCallback, useEffect } from "react";
import {
  GraduationCap,
  ArrowLeft,
  Sparkles,
  BarChart3,
  Clock,
  Play,
  Trash2,
  Loader2,
} from "lucide-react";
import Link from "next/link";

import ExamSelector from "./ExamSelector";
import ScholarQuizGenerator from "./ScholarQuizGenerator";
import QuizRenderer from "./QuizRenderer";
import ScholarQuizResults from "./ScholarQuizResults";
import AnalyticsDashboard from "./AnalyticsDashboard";
import { useToast } from "@/components/ui/Toast";

import type {
  ExamCategory,
  GeneratedQuestion,
  ScholarDrillPrefill,
  ScholarMockSession,
  ScholarQuestionLog,
  ScholarSessionDetailResponse,
} from "@/lib/scholar/types";

type ScholarView = "setup" | "quiz" | "results";
type SetupTab = "practice" | "analytics";

type ScholarWorkspaceProps = {
  userId: string;
  userName: string;
};

function toGeneratedQuestions(logs: ScholarQuestionLog[]): GeneratedQuestion[] {
  return logs.map((log) => ({
    questionNumber: log.questionNumber,
    questionType: log.questionType,
    questionText: log.questionText,
    options: log.options,
    correctAnswer: log.correctAnswer,
    explanation: log.explanation ?? "",
    subjectTag: log.subjectTag,
    topicTag: log.topicTag ?? undefined,
    difficulty: (log.difficulty === "easy" ||
    log.difficulty === "medium" ||
    log.difficulty === "hard"
      ? log.difficulty
      : "medium") as GeneratedQuestion["difficulty"],
  }));
}

function syncSessionUrl(sessionId: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (sessionId) {
    url.searchParams.set("session", sessionId);
  } else {
    url.searchParams.delete("session");
  }
  window.history.replaceState({}, "", url.toString());
}

export default function ScholarWorkspace({
  userName,
}: ScholarWorkspaceProps) {
  const { addToast } = useToast();
  const [selectedExam, setSelectedExam] = useState<ExamCategory>("upsc_cse");
  const [currentView, setCurrentView] = useState<ScholarView>("setup");
  const [setupTab, setSetupTab] = useState<SetupTab>("practice");
  const [session, setSession] = useState<ScholarMockSession | null>(null);
  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [initialLogs, setInitialLogs] = useState<ScholarQuestionLog[] | undefined>(
    undefined,
  );
  const [completedSession, setCompletedSession] =
    useState<ScholarMockSession | null>(null);
  const [completedQuestions, setCompletedQuestions] = useState<
    ScholarQuestionLog[]
  >([]);
  const [inProgressSessions, setInProgressSessions] = useState<
    ScholarMockSession[]
  >([]);
  const [isLoadingSession, setIsLoadingSession] = useState(false);
  const [drillPrefill, setDrillPrefill] =
    useState<ScholarDrillPrefill | null>(null);

  const loadInProgressSessions = useCallback(async (exam: ExamCategory) => {
    try {
      const response = await fetch(
        `/api/scholar/sessions?examType=${exam}&status=in_progress&limit=3`,
      );
      if (!response.ok) return;
      const data = (await response.json()) as {
        sessions?: ScholarMockSession[];
      };
      setInProgressSessions(data.sessions ?? []);
    } catch {
      // Non-fatal: setup remains usable without the resume banner
    }
  }, []);

  const handleOpenSession = useCallback(
    async (sessionId: string) => {
      setIsLoadingSession(true);
      try {
        const response = await fetch(`/api/scholar/sessions/${sessionId}`);
        if (!response.ok) {
          const errData = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errData.error || "Could not load session.");
        }

        const data = (await response.json()) as ScholarSessionDetailResponse;
        setSelectedExam(data.session.examCategory);
        syncSessionUrl(data.session.id);

        if (data.session.status === "completed") {
          setCompletedSession(data.session);
          setCompletedQuestions(data.questions);
          setSession(null);
          setQuestions([]);
          setInitialLogs(undefined);
          setCurrentView("results");
        } else {
          setSession(data.session);
          setQuestions(toGeneratedQuestions(data.questions));
          setInitialLogs(data.questions);
          setCompletedSession(null);
          setCompletedQuestions([]);
          setCurrentView("quiz");
        }
      } catch (err) {
        addToast(
          err instanceof Error ? err.message : "Could not open session.",
          "error",
        );
        syncSessionUrl(null);
      } finally {
        setIsLoadingSession(false);
      }
    },
    [addToast],
  );

  // Restore ?session=<id> on initial mount if present
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sessionId = new URLSearchParams(window.location.search).get(
      "session",
    );
    if (sessionId) {
      void handleOpenSession(sessionId);
    }
  }, [handleOpenSession]);

  // Refresh unfinished sessions list while on setup
  useEffect(() => {
    if (currentView === "setup") {
      void loadInProgressSessions(selectedExam);
    }
  }, [currentView, loadInProgressSessions, selectedExam]);

  const handleDiscardSession = useCallback(
    async (sessionId: string) => {
      try {
        const response = await fetch(`/api/scholar/sessions/${sessionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "abandon" }),
        });
        if (!response.ok) {
          throw new Error("Could not discard session.");
        }
        setInProgressSessions((prev) => prev.filter((s) => s.id !== sessionId));
        addToast("Unfinished assessment discarded.", "info");
      } catch (err) {
        addToast(
          err instanceof Error ? err.message : "Could not discard session.",
          "error",
        );
      }
    },
    [addToast],
  );

  const handleAssessmentGenerated = useCallback(
    (newSession: ScholarMockSession, newQuestions: GeneratedQuestion[]) => {
      setSession(newSession);
      setQuestions(newQuestions);
      setInitialLogs(undefined);
      syncSessionUrl(newSession.id);
      setCurrentView("quiz");
    },
    [],
  );

  const handleQuizCompleted = useCallback(
    (
      finalSession: ScholarMockSession,
      finalQuestions: ScholarQuestionLog[],
    ) => {
      setCompletedSession(finalSession);
      setCompletedQuestions(finalQuestions);
      setInitialLogs(undefined);
      syncSessionUrl(finalSession.id);
      setCurrentView("results");
    },
    [],
  );

  const handleReturnToSetup = useCallback(() => {
    setSession(null);
    setQuestions([]);
    setInitialLogs(undefined);
    setCompletedSession(null);
    setCompletedQuestions([]);
    syncSessionUrl(null);
    setCurrentView("setup");
  }, []);

  const handleStartDrill = useCallback((prefill: ScholarDrillPrefill) => {
    if (prefill.examType) {
      setSelectedExam(prefill.examType);
    }
    setDrillPrefill(prefill);
    setSession(null);
    setQuestions([]);
    setInitialLogs(undefined);
    setCompletedSession(null);
    setCompletedQuestions([]);
    syncSessionUrl(null);
    setSetupTab("practice");
    setCurrentView("setup");
  }, []);

  return (
    <div className="flex h-full flex-col">
      {/* ── Scholar Sub-Header ── */}
      <div className="relative z-40 shrink-0 border-b border-white/[0.06] bg-slate-950/40 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.03] text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>

            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/20 to-orange-500/20 shadow-inner ring-1 ring-white/10">
                <GraduationCap className="h-5 w-5 text-amber-300" />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-amber-400/80">
                  Lexora Scholar
                </p>
                <p className="text-xs font-bold text-white">
                  Omni-Exam Strategist
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Tab Switcher (only visible in setup view) */}
            {currentView === "setup" && (
              <div className="hidden items-center gap-0.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-0.5 sm:flex">
                <button
                  type="button"
                  onClick={() => setSetupTab("practice")}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[11px] font-bold transition-all ${
                    setupTab === "practice"
                      ? "bg-amber-500/10 text-amber-200 shadow-sm"
                      : "text-slate-500 hover:text-slate-300"
                  }`}
                  id="scholar-tab-practice"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Practice
                </button>
                <button
                  type="button"
                  onClick={() => setSetupTab("analytics")}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[11px] font-bold transition-all ${
                    setupTab === "analytics"
                      ? "bg-amber-500/10 text-amber-200 shadow-sm"
                      : "text-slate-500 hover:text-slate-300"
                  }`}
                  id="scholar-tab-analytics"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  Analytics
                </button>
              </div>
            )}

            <ExamSelector
              selectedExam={selectedExam}
              onExamChange={(exam) => {
                setSelectedExam(exam);
              }}
              disabled={currentView === "quiz"}
            />

            <div className="hidden items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-400 md:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
              Scholar Mode
            </div>
          </div>
        </div>
      </div>

      {/* ── Main Content Area ── */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl px-6 py-8">
          {isLoadingSession ? (
            <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
              <Loader2 className="h-10 w-10 animate-spin text-amber-300" />
              <p className="text-sm font-medium text-slate-400">
                Loading assessment session...
              </p>
            </div>
          ) : (
            <>
              {currentView === "setup" && setupTab === "practice" && (
                <div className="reveal-rise">
                  {/* Welcome Banner */}
                  <div className="mb-8 overflow-hidden rounded-3xl border border-white/[0.08] bg-gradient-to-br from-amber-500/[0.06] to-orange-600/[0.03] p-8 backdrop-blur-xl">
                    <div className="flex items-start justify-between">
                      <div>
                        <h1 className="text-2xl font-bold text-white sm:text-3xl">
                          Welcome back,{" "}
                          <span className="bg-gradient-to-r from-amber-300 to-orange-400 bg-clip-text text-transparent">
                            {userName}
                          </span>
                        </h1>
                        <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
                          Select your target exam, choose a subject, and let
                          Lexora Scholar generate an AI-powered mock assessment
                          tailored to your preparation level.
                        </p>
                      </div>
                      <div className="hidden lg:block">
                        <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/10 to-orange-500/10 ring-1 ring-white/[0.08]">
                          <GraduationCap className="h-10 w-10 text-amber-300/60" />
                        </div>
                      </div>
                    </div>

                    {/* Mobile tab switcher */}
                    <div className="mt-4 flex items-center gap-2 sm:hidden">
                      <button
                        type="button"
                        onClick={() => setSetupTab("practice")}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-400/20 bg-amber-500/10 py-2.5 text-xs font-bold text-amber-200 transition"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        Practice
                      </button>
                      <button
                        type="button"
                        onClick={() => setSetupTab("analytics")}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.06] py-2.5 text-xs font-bold text-slate-500 transition"
                      >
                        <BarChart3 className="h-3.5 w-3.5" />
                        Analytics
                      </button>
                    </div>
                  </div>

                  {/* Resume Unfinished Assessments */}
                  {inProgressSessions.length > 0 && (
                    <div className="mb-6 rounded-3xl border border-amber-400/20 bg-amber-500/[0.04] p-5 backdrop-blur-xl">
                      <div className="mb-3 flex items-center gap-2">
                        <Clock className="h-4 w-4 text-amber-300" />
                        <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-amber-200">
                          Resume Unfinished Assessment
                        </h2>
                      </div>
                      <div className="flex flex-col gap-2.5">
                        {inProgressSessions.map((pending) => {
                          const answeredCount =
                            pending.correctAnswers + pending.wrongAnswers;
                          return (
                            <div
                              key={pending.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] px-4 py-3"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-white">
                                  {pending.title}
                                </p>
                                <p className="text-xs text-slate-400">
                                  {answeredCount} / {pending.totalQuestions}{" "}
                                  answered
                                  {pending.timeLimitSecs
                                    ? ` • Timed (${Math.max(0, Math.ceil((pending.timeLimitSecs - pending.timeSpentSecs) / 60))}m left)`
                                    : " • Tutor Mode"}
                                  {pending.difficulty
                                    ? ` • ${pending.difficulty}`
                                    : ""}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleDiscardSession(pending.id)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-bold text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Discard
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleOpenSession(pending.id)
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-2 text-xs font-bold text-white shadow transition hover:brightness-110"
                                >
                                  <Play className="h-3.5 w-3.5" />
                                  Resume
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <ScholarQuizGenerator
                    selectedExam={selectedExam}
                    drillPrefill={drillPrefill}
                    onClearDrill={() => setDrillPrefill(null)}
                    onGenerated={handleAssessmentGenerated}
                  />
                </div>
              )}

              {currentView === "setup" && setupTab === "analytics" && (
                <AnalyticsDashboard
                  selectedExam={selectedExam}
                  onResumeSession={(id) => void handleOpenSession(id)}
                  onStartDrill={handleStartDrill}
                />
              )}

              {currentView === "quiz" && session && questions.length > 0 && (
                <QuizRenderer
                  key={session.id}
                  session={session}
                  questions={questions}
                  initialLogs={initialLogs}
                  onCompleted={handleQuizCompleted}
                  onExit={handleReturnToSetup}
                />
              )}

              {currentView === "results" &&
                completedSession &&
                completedQuestions.length > 0 && (
                  <ScholarQuizResults
                    session={completedSession}
                    questions={completedQuestions}
                    onReturnToSetup={handleReturnToSetup}
                    onDrillWeakness={handleStartDrill}
                    selectedExam={selectedExam}
                  />
                )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}


