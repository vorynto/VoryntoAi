import { describe, expect, it } from "vitest";
import { asBrief, playbookFor } from "./playbook";
describe("playbooks", () => {
  it("opens the company’s own kind of business, or the one asked for", () => {
    const have = ["Retail", "Restaurant", ""];
    expect(playbookFor(undefined, "Retail", have)).toBe("Retail"); expect(playbookFor("Restaurant", "Retail", have)).toBe("Restaurant");
    expect(playbookFor("Nonsense", "Retail", have)).toBe("Retail"); expect(playbookFor(undefined, "Other", have)).toBe(""); expect(playbookFor("", null, have)).toBe("");
  });
  it("never starts a form with more than it can hold", () => { expect(asBrief({ title: "Tip", body: "x".repeat(900) })).toHaveLength(600); expect(asBrief({ title: "Tip", body: "Do this." })).toBe("Tip. Do this."); });
});
