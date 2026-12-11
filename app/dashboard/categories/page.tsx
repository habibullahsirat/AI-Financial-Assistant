import { Suspense } from "react";
import { connection } from "next/server";
import { CategoryManager } from "@/components/categories/category-manager";
import { requireFinanceUser } from "@/lib/finance/context";
import { listCategories } from "@/lib/transactions/service";

async function CategoriesContent() {
  await connection();
  const user = await requireFinanceUser();
  const categories = await listCategories(user.id);
  return (
    <div className="page-content wide-content">
      <p className="eyebrow">
        <span className="eyebrow-dot" />
        ORGANIZE
      </p>
      <h1>Categories</h1>
      <p className="dashboard-intro">
        Categories help make your income and spending easier to understand.
        Default categories are protected; custom categories in use cannot be
        deleted.
      </p>
      <CategoryManager categories={categories} />
    </div>
  );
}

export default function CategoriesPage() {
  return (
    <Suspense
      fallback={<div className="loading-shell">Loading categories…</div>}
    >
      <CategoriesContent />
    </Suspense>
  );
}
