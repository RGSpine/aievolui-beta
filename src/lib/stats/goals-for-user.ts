import { prisma } from "@/lib/prisma";

export type UserGoalData = {
  id: string;
  type: string;
  target: number;
  createdAt: string;
  updatedAt: string;
};

export type GoalWithProgress = {
  goal: UserGoalData;
  currentProgress: number;
  progressPercent: number;
  daysRemaining: number;
  periodEndDate: string;
};

function getDateRangeAndEnd(type: string): { start: Date; periodEnd: Date } {
  const now = new Date();
  if (type === "WEEKLY") {
    const start = new Date(now);
    start.setDate(now.getDate() - now.getDay());
    start.setHours(0, 0, 0, 0);
    const periodEnd = new Date(start);
    periodEnd.setDate(start.getDate() + 6);
    periodEnd.setHours(23, 59, 59, 999);
    return { start, periodEnd };
  }
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  start.setHours(0, 0, 0, 0);
  const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  periodEnd.setHours(23, 59, 59, 999);
  return { start, periodEnd };
}

function getDaysRemaining(periodEnd: Date): number {
  const diffMs = periodEnd.getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export async function listGoalsWithProgressForUser(userId: string): Promise<GoalWithProgress[]> {
  const goals = await prisma.userGoal.findMany({
    where: { userId },
    orderBy: { type: "asc" },
  });
  return Promise.all(
    goals.map(async (goal) => {
      const { start, periodEnd } = getDateRangeAndEnd(goal.type);
      const evolutionsCount = await prisma.evolution.count({
        where: {
          patient: { userId },
          createdAt: { gte: start, lte: new Date() },
        },
      });
      const progressPercent = Math.min(100, Math.round((evolutionsCount / goal.target) * 100));
      return {
        goal: {
          id: goal.id,
          type: goal.type,
          target: goal.target,
          createdAt: goal.createdAt.toISOString(),
          updatedAt: goal.updatedAt.toISOString(),
        },
        currentProgress: evolutionsCount,
        progressPercent,
        daysRemaining: getDaysRemaining(periodEnd),
        periodEndDate: periodEnd.toISOString(),
      };
    }),
  );
}

export async function upsertGoalForUser(
  userId: string,
  target: number,
  type: "WEEKLY" | "MONTHLY",
): Promise<GoalWithProgress> {
  const existing = await prisma.userGoal.findFirst({
    where: { userId, type },
  });
  const goal = existing
    ? await prisma.userGoal.update({
        where: { id: existing.id },
        data: { target },
      })
    : await prisma.userGoal.create({
        data: { userId, type, target },
      });
  const listed = await listGoalsWithProgressForUser(userId);
  const row = listed.find((item) => item.goal.id === goal.id);
  if (!row) {
    throw new Error("Meta salva, mas não foi possível recalcular o progresso.");
  }
  return row;
}

export async function deleteGoalTypeForUser(
  userId: string,
  type: "WEEKLY" | "MONTHLY",
): Promise<void> {
  await prisma.userGoal.deleteMany({ where: { userId, type } });
}
