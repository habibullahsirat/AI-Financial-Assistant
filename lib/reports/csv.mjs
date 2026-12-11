export function csvCell(value) {
  const text = String(value);
  const protectedValue = /^[\s\u0000-\u001f]*[=+\-@]/.test(text)
    ? `'${text}`
    : text;
  return `"${protectedValue.replaceAll('"', '""')}"`;
}

export function reportCsv(transactions) {
  const header = [
    "Transaction date",
    "Description",
    "Type",
    "Category",
    "Amount (BDT)",
  ];
  const rows = transactions.map((transaction) => [
    transaction.date,
    transaction.description,
    transaction.type,
    transaction.category,
    transaction.amount,
  ]);
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
