import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma";

const WINDOW_SECONDS = 900;
const REQUEST_LIMIT = 10;

export async function consumeAiChatQuota(userId: string) {
  const prisma = getPrismaClient();
  const rows = await prisma.$queryRaw<Array<{ allowed: boolean; retry_after: number }>>(Prisma.sql`
    WITH current_window AS (
      SELECT to_timestamp(floor(extract(epoch FROM now()) / ${WINDOW_SECONDS}) * ${WINDOW_SECONDS}) AS window_start
    ), changed AS (
      INSERT INTO public.ai_rate_limit_buckets (user_id, window_start, hit_count)
      SELECT ${userId}::uuid, current_window.window_start, 1 FROM current_window
      ON CONFLICT (user_id, window_start) DO UPDATE
        SET hit_count = ai_rate_limit_buckets.hit_count + 1
        WHERE ai_rate_limit_buckets.hit_count < ${REQUEST_LIMIT}
      RETURNING hit_count
    )
    SELECT EXISTS(SELECT 1 FROM changed) AS allowed,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((current_window.window_start + interval '15 minutes') - now())))::int) AS retry_after
    FROM current_window
  `);
  // Cleanup runs only after the atomic quota upsert has decided this request.
  // A cleanup failure must not fail open or allow another provider call.
  const quota = rows[0] ?? { allowed: false, retry_after: WINDOW_SECONDS };
  if (!quota.allowed) return quota;
  try {
    await prisma.$executeRaw(Prisma.sql`DELETE FROM public.ai_rate_limit_buckets WHERE user_id = ${userId}::uuid AND window_start < now() - interval '24 hours'`);
  } catch {
    // Old buckets are non-authoritative; cleanup failure must not disable quota.
  }
  return quota;
}
