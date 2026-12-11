-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('INCOME', 'EXPENSE');

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "normalized_name" VARCHAR(80) NOT NULL,
    "type" "TransactionType" NOT NULL,
    "color" VARCHAR(7) NOT NULL DEFAULT '#27684f',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "type" "TransactionType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "transaction_date" DATE NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "categories_user_id_type_idx" ON "categories"("user_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "categories_user_id_id_type_key" ON "categories"("user_id", "id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "categories_user_type_normalized_name_key" ON "categories"("user_id", "type", "normalized_name");

-- CreateIndex
CREATE INDEX "transactions_user_date_created_id_idx" ON "transactions"("user_id", "transaction_date", "created_at", "id");

-- CreateIndex
CREATE INDEX "transactions_user_type_date_idx" ON "transactions"("user_id", "type", "transaction_date");

-- CreateIndex
CREATE INDEX "transactions_user_category_date_idx" ON "transactions"("user_id", "category_id", "transaction_date");

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transactions" ADD CONSTRAINT "transactions_user_id_category_id_type_fkey" FOREIGN KEY ("user_id", "category_id", "type") REFERENCES "categories"("user_id", "id", "type") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Persist only positive, finite monetary values and meaningful descriptions.
ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_amount_positive_check" CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric),
  ADD CONSTRAINT "transactions_description_nonblank_check" CHECK (length(btrim("description")) > 0);
ALTER TABLE "categories"
  ADD CONSTRAINT "categories_name_nonblank_check" CHECK (length(btrim("name")) > 0),
  ADD CONSTRAINT "categories_color_hex_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$');

-- These tables are in the public schema and may be reachable through Supabase's
-- Data API. Keep client-role access owner-scoped even though Prisma is server-only.
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.categories, public.transactions FROM PUBLIC, anon, authenticated;
-- App mutations use owner-checked Server Actions and Prisma. The Data API is
-- intentionally read-only for authenticated clients; RLS limits those reads.
GRANT SELECT ON TABLE public.categories, public.transactions TO authenticated;

CREATE POLICY categories_select_own ON public.categories
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE POLICY transactions_select_own ON public.transactions
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
