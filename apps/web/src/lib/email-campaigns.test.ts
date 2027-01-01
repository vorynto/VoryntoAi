import { describe, expect, it } from "vitest";
import { peopleColumns, readPeople, share, whyPaused } from "./email-campaigns";
describe("people", () => {
  it("reads names and addresses however they were typed", () => {
    expect(readPeople("Priya Raman, priya@x.in\nravi@x.in\n\n\"Meena S\" <meena@x.in>\nno address")).toEqual([{ email: "priya@x.in", name: "Priya Raman" }, { email: "ravi@x.in", name: "" }, { email: "meena@x.in", name: "Meena S" }, { email: "no address", name: "" }]);
  });
  it("finds the address column by its heading, or by what's in it", () => {
    expect(peopleColumns(["Name", "E-mail"], ["a", "b"])).toEqual({ email: 1, name: 0 }); expect(peopleColumns(["Who", "Contact"], ["Asha", "a@x.in"])).toEqual({ email: 1, name: -1 }); expect(peopleColumns(["Name"], ["Asha"]).email).toBe(-1);
  });
  it("explains a pause in words", () => { expect(whyPaused(null)).toMatch(/team paused/); expect(whyPaused("EMAIL_NO_PEOPLE")).toMatch(/Nobody/); expect(whyPaused("LIMIT_REACHED:email_sends")).not.toMatch(/_/); expect(share(1, 3)).toBe("33.3%"); expect(share(0, 0)).toBe("—"); });
});
