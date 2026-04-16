import { NextResponse } from "next/server";
import { getEditedDuration } from "@vokk/shared";
import {
  createManualCut,
  deleteCut,
  getCuts,
  getProject,
  updateCutApplied
} from "@vokk/shared/server/db";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return NextResponse.json({ cuts: getCuts(id) });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const duration = project.duration_seconds ?? 0;
  const body = (await request.json()) as { startTime?: number; endTime?: number };
  const range = normalizeCutRange(body.startTime, body.endTime, duration);
  if (!range) {
    return NextResponse.json({ error: "Choose a valid start and end time." }, { status: 400 });
  }

  const nextCut = {
    id: "preview",
    project_id: id,
    start_time: range.startTime,
    end_time: range.endTime,
    reason: "manual" as const,
    transcript_excerpt: null,
    is_applied: true,
    source: "user" as const
  };

  if (getEditedDuration(duration, [...getCuts(id), nextCut]) < 0.1) {
    return NextResponse.json({ error: "Leave at least a small playable section." }, { status: 400 });
  }

  createManualCut(id, range);
  return NextResponse.json({ cuts: getCuts(id), project: getProject(id) });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  const body = (await request.json()) as { cutId?: string; isApplied?: boolean };
  if (!body.cutId || typeof body.isApplied !== "boolean") {
    return NextResponse.json({ error: "Cut and state are required." }, { status: 400 });
  }

  if (body.isApplied) {
    const cuts = getCuts(id).map((cut) => (cut.id === body.cutId ? { ...cut, is_applied: true } : cut));
    if (getEditedDuration(project.duration_seconds ?? 0, cuts) < 0.1) {
      return NextResponse.json({ error: "Leave at least a small playable section." }, { status: 400 });
    }
  }

  const cut = updateCutApplied(id, body.cutId, body.isApplied);
  if (!cut) {
    return NextResponse.json({ error: "Cut not found." }, { status: 404 });
  }

  return NextResponse.json({ cuts: getCuts(id), project: getProject(id) });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = (await request.json()) as { cutId?: string };
  if (!body.cutId) {
    return NextResponse.json({ error: "Cut is required." }, { status: 400 });
  }

  const removed = deleteCut(id, body.cutId);
  if (!removed) {
    return NextResponse.json({ error: "Cut not found." }, { status: 404 });
  }

  return NextResponse.json({ cuts: getCuts(id), project: getProject(id) });
}

function normalizeCutRange(startTime: unknown, endTime: unknown, durationSeconds: number) {
  const start = Number(startTime);
  const end = Number(endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return null;
  }

  const normalizedStart = Math.max(0, Math.min(durationSeconds, start));
  const normalizedEnd = Math.max(0, Math.min(durationSeconds, end));
  if (normalizedEnd - normalizedStart < 0.05) return null;

  return {
    startTime: roundTime(normalizedStart),
    endTime: roundTime(normalizedEnd)
  };
}

function roundTime(time: number) {
  return Math.round(time * 100) / 100;
}
