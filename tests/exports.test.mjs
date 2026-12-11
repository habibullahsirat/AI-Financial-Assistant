import test from "node:test";
import assert from "node:assert/strict";
import {
  exportFileName,
  tableCsv,
  validateExportRequest,
  versionedExportEnvelope,
} from "../lib/exports/rules.mjs";

test("export request accepts only supported formats and allowlisted datasets", () => {
  assert.deepEqual(validateExportRequest(new URLSearchParams("format=json")), {
    ok: true,
    format: "json",
    dataset: null,
  });
  assert.deepEqual(
    validateExportRequest(
      new URLSearchParams("format=csv&dataset=transactions"),
    ),
    { ok: true, format: "csv", dataset: "transactions" },
  );
  assert.equal(
    validateExportRequest(new URLSearchParams("format=csv&dataset=profiles"))
      .ok,
    false,
  );
  assert.equal(
    validateExportRequest(
      new URLSearchParams("format=zip&dataset=transactions"),
    ).ok,
    false,
  );
});

test("dataset CSV exports quote Unicode and special characters, neutralize formulas, and preserve exact amounts", () => {
  const csv = tableCsv(
    ["Name", "Amount (BDT)"],
    [
      ['বাংলা, "rent"\nnext', "1200.10"],
      ['=HYPERLINK("x")', "2.01"],
    ],
  );
  assert.ok(csv.startsWith('\uFEFF"Name","Amount (BDT)"\r\n'));
  assert.match(csv, /বাংলা, ""rent""\nnext/);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"1200\.10"/);
  assert.ok(csv.endsWith("\r\n"));
});

test("empty CSV datasets remain valid and JSON exports have a versioned, secret-free envelope", () => {
  assert.equal(tableCsv(["ID", "Amount"], []), '\uFEFF"ID","Amount"\r\n');
  const archive = versionedExportEnvelope(
    { transactions: [{ id: "record-1", amount: "1.05" }] },
    "owner@example.test",
    "2026-10-28T00:00:00.000Z",
  );
  assert.equal(archive.formatVersion, 1);
  assert.equal(archive.data.transactions[0].amount, "1.05");
  assert.equal("userId" in archive, false);
  assert.equal("accessToken" in archive, false);
  assert.equal("password" in archive, false);
});

test("export filenames are generated only from fixed format and dataset values", () => {
  assert.equal(exportFileName("json"), "fintrack-all-data.json");
  assert.equal(
    exportFileName("csv", "transactions"),
    "fintrack-transactions.csv",
  );
});
