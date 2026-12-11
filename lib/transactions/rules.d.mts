export function isUuid(value: string): boolean;
export function parseDateOnly(value: string): string | null;
export function dateOnlyToUtcDate(value: string): Date | null;
export function validateTransactionFields(input: {
  type: string;
  amount: string;
  categoryId: string;
  description: string;
  transactionDate: string;
}):
  | {
      ok: true;
      value: {
        type: string;
        amount: string;
        categoryId: string;
        description: string;
        transactionDate: string;
      };
    }
  | { ok: false; message: string };
export function categoryMatchesTransaction(
  userId: string,
  type: string,
  category: { userId: string; type: string } | null,
): boolean;
export function categoryDeletionBlock(category: {
  isDefault: boolean;
  transactionCount: number;
  budgetCount?: number;
  recurringRuleCount?: number;
}): string | null;
