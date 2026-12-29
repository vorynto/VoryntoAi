import { expect, it } from "vitest";
import { errorMessage } from "./errors";
import { fromPaise, guessColumns, parseCsv, toCsv, toPaise } from "./leads";
it("reads amounts the way people type them", () => {
  expect(["₹2,50,000", "Rs. 499.5", "", "0.05"].map(toPaise)).toEqual(["25000000", "49950", null, "5"]);
  for (const v of ["2.5 lakh", "-5", "1.234", "1e9"]) expect(toPaise(v), v).toBeUndefined();
  expect([fromPaise(25000000), fromPaise(49950), fromPaise(null)]).toEqual(["250000", "499.50", ""]);
});
it("reads CSV as spreadsheets write it", () => {
  expect(parseCsv('\uFEFFName,Note\r\n"Raman, Asha","Said ""yes""\nCall back"\r\n\r\n,\r\nRavi,')).toEqual([["Name", "Note"], ["Raman, Asha", 'Said "yes"\nCall back'], ["Ravi", ""]]);
  expect(parseCsv("Name;Phone\nA;1")).toEqual([["Name", "Phone"], ["A", "1"]]); expect(parseCsv("Name\tPhone\rA\t1")).toEqual([["Name", "Phone"], ["A", "1"]]); expect(parseCsv("")).toEqual([]);
});
it("writes CSV that can’t run a formula, and that reads back the same", () => {
  const rows = [["Name", "Phone"], ['=HYPERLINK("http://x")', "+91 98400 12345"], ["@cmd", "-1+1"], ["a, b\nc", ""]]; const csv = toCsv(rows);
  expect(csv).toContain(`"'=HYPERLINK(`); expect(csv).toContain("'@cmd,'-1+1"); expect(csv).toContain(",+91 98400 12345\r\n"); expect(parseCsv(csv)).toEqual(rows);
});
it("guesses columns, using each field once", () => {
  expect(guessColumns(["Full Name", "Mobile No", "E-mail", "Campaign Name", "Ad Set Name", "Ad name", "Budget", "Remarks", "ID", "Company name"])).toEqual(["name", "phone", "email", "campaign", "ad_set", "ad", "value", "note", "", ""]);
});
it("explains lead errors in words", () => { expect(errorMessage({ message: "STAGE_IN_USE:Site visit" })).toBe("Move the leads out of Site visit before you remove it."); expect(errorMessage({ message: "LEAD_HELD" })).toMatch(/Ask a manager/); });
