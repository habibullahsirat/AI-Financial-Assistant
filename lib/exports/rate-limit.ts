import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getPrismaClient } from "@/lib/prisma";

const WINDOW_SECONDS = 900;
const EXPORT_LIMIT = 10;

export async function consumeFinancialExportQuota(userId: string) {
  const prisma = getPrismaClient();
  await prisma.$executeRaw(
    Prisma.sql`DELETE FROM public.export_rate_limit_buckets WHERE user_id = ${userId}::uuid AND scope = 'financial-export' AND window_start < now() - interval '24 hours'`,
  );
  const rows = await prisma.$queryRaw<
    Array<{ allowed: boolean; retry_after: number }>
  >(Prisma.sql`
    WITH current_window AS (
      SELECT to_timestamp(floor(extract(epoch FROM now()) / ${WINDOW_SECONDS}) * ${WINDOW_SECONDS}) AS window_start
    ), changed AS (
      INSERT INTO public.export_rate_limit_buckets (user_id, scope, window_start, hit_count)
      SELECT ${userId}::uuid, 'financial-export', current_window.window_start, 1 FROM current_window
      ON CONFLICT (user_id, scope, window_start) DO UPDATE
        SET hit_count = export_rate_limit_buckets.hit_count + 1
        WHERE export_rate_limit_buckets.hit_count < ${EXPORT_LIMIT}
      RETURNING hit_count, window_start
    )
    SELECT EXISTS(SELECT 1 FROM changed) AS allowed,
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM ((current_window.window_start + interval '15 minutes') - now())))::int) AS retry_after
    FROM current_window
  `);
  return rows[0] ?? { allowed: false, retry_after: WINDOW_SECONDS };
}
