"use client";

import { useActionState } from "react";
import { createCategoryAction, deleteCategoryAction, updateCategoryAction } from "@/app/actions/transactions";
import type { TransactionType } from "@/generated/prisma/client";

const COLORS = ["#b75e46", "#5876a0", "#8266a7", "#4c8290", "#55917a", "#b37b35", "#4c7191", "#9c6484", "#aa755e", "#477f8b", "#75806e", "#398161", "#517aa0", "#6d8e4d", "#846ba7", "#a96886", "#727f65", "#27684f"];
type Category = { id: string; name: string; type: TransactionType; color: string; isDefault: boolean; _count: { transactions: number; budgets: number } };

function ColorSelect({ name, defaultValue }: { name: string; defaultValue: string }) {
  return <select name={name} aria-label="Category color" defaultValue={defaultValue}>{COLORS.map((color) => <option key={color} value={color}>{color}</option>)}</select>;
}

function CreateCategoryForm() {
  const [state, action, pending] = useActionState(createCategoryAction, { message: "" });
  return <form action={action} className="category-create-form">
    <label className="field"><span>Category name</span><input name="name" maxLength={80} required placeholder="e.g. Home supplies" /></label>
    <label className="field"><span>Type</span><select name="type" defaultValue="EXPENSE"><option value="EXPENSE">Expense</option><option value="INCOME">Income</option></select></label>
    <label className="field"><span>Color</span><ColorSelect name="color" defaultValue="#27684f" /></label>
    <button className="button form-button" disabled={pending}>{pending ? "Adding…" : "Add category"}</button>
    {state.message && <p className={state.success ? "form-message success" : "form-message"} role={state.success ? "status" : "alert"}>{state.message}</p>}
  </form>;
}

function CategoryRow({ category }: { category: Category }) {
  const [editState, editAction, editing] = useActionState(updateCategoryAction, { message: "" });
  const [deleteState, deleteAction, deleting] = useActionState(deleteCategoryAction, { message: "" });
  return <article className="category-row">
    <span className="category-swatch" style={{ backgroundColor: category.color }} aria-hidden="true" />
    {category.isDefault ? <div className="category-name"><strong>{category.name}</strong><span>Default · {category._count.transactions} transactions</span></div> : <>
      <form action={editAction} className="category-edit-form">
        <input type="hidden" name="categoryId" value={category.id} />
        <label className="field"><span className="visually-hidden">Category name</span><input name="name" maxLength={80} required defaultValue={category.name} /></label>
        <ColorSelect name="color" defaultValue={category.color} />
        <button className="button button-small" disabled={editing}>{editing ? "Saving…" : "Save"}</button>
        {editState.message && <span role={editState.success ? "status" : "alert"} className={editState.success ? "form-message success" : "form-message"}>{editState.message}</span>}
      </form>
      <span className="category-usage">{category._count.transactions} transactions · {category._count.budgets} budgets</span>
      <form action={deleteAction} onSubmit={(event) => { if (!window.confirm(`Delete ${category.name}? Categories referenced by transactions or budgets cannot be deleted.`)) event.preventDefault(); }}>
        <input type="hidden" name="categoryId" value={category.id} />
        <button className="text-danger" disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</button>
        {deleteState.message && <span role={deleteState.success ? "status" : "alert"} className={deleteState.success ? "form-message success" : "form-message"}>{deleteState.message}</span>}
      </form>
    </>}
  </article>;
}

export function CategoryManager({ categories }: { categories: Category[] }) {
  const expenses = categories.filter((category) => category.type === "EXPENSE");
  const income = categories.filter((category) => category.type === "INCOME");
  return <div className="category-manager">
    <section className="settings-card"><h2>Add a category</h2><CreateCategoryForm /></section>
    {([ ["Expense categories", expenses], ["Income categories", income] ] as const).map(([heading, items]) => <section className="category-group" key={heading}>
      <h2>{heading}</h2><div className="category-list">{items.map((category) => <CategoryRow key={category.id} category={category} />)}</div>
    </section>)}
  </div>;
}
