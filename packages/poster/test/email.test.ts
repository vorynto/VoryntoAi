import { describe, expect, it } from "vitest";
import { EMAIL_DESIGNS, emailBlock, emailBriefSchema, emailByRules, emailProblems, personal, renderEmailCampaign } from "../src/email.ts";
const at = { picture: (id: string) => `https://x.in/p/${id}`, link: (n: number) => `https://x.in/go/${n}`, stop: "https://x.in/stop" };
const base = { subject: "For {name}", preview: "", name: "Priya Raman", brand: { name: "Tea & Co", color: "#ffcc00" }, address: "12 Anna Salai\nChennai", logo: null };
describe("emails", () => {
  it("can't be broken by what people type", () => {
    const r = renderEmailCampaign({ ...base, subject: "Hi\r\nBcc: a@x.in", name: "<b>Eve</b>", content: { blocks: [emailBlock("text", { text: "<script>x</script> {name}" }), emailBlock("button", { text: "\"Go\"", link: "https://a.in/?a=1&b=2" })] } }, at);
    expect(r.html).not.toMatch(/<script|<b>Eve/); expect(r.html).toContain("https://x.in/go/1"); expect(r.html).not.toContain("a.in/?a"); expect(r.subject).toBe("Hi Bcc: a@x.in");
  });
  it("always carries the address and a way to stop, in both versions", () => {
    const r = renderEmailCampaign({ ...base, content: { blocks: [emailBlock("text", { text: "Hello" })] } }, at); for (const v of [r.html, r.text]) { expect(v).toContain("https://x.in/stop"); expect(v).toContain("12 Anna Salai"); } expect(r.html).toContain("Tea &#38; Co"); expect(r.html).not.toContain("<img");
  });
  it("uses the first name, or a plain word, and readable button text", () => {
    expect(personal("Hi {name}", "Priya Raman")).toBe("Hi Priya"); expect(personal("Hi {NAME}", " ")).toBe("Hi there"); const html = (color: string) => renderEmailCampaign({ ...base, brand: { name: "x", color }, content: { blocks: [emailBlock("button", { text: "Go", link: "https://a.in" })] } }, at).html; expect(html("#ffcc00")).toContain("color:#0f1216;padding"); expect(html("#0f3d56")).toContain("color:#ffffff;padding"); expect(html("red;}")).toContain("#0f3d56");
  });
  it("starts from the person's own words, with offer and link as typed", () => {
    const b = emailBriefSchema.parse({ about: "New beans from Coorg. Come and taste them this week.", offer: "₹499 for 500 g", link: "https://k.in/beans", language: "en" }); const e = emailByRules(b); expect(e.subject).toBe("New beans from Coorg"); expect(e.content.blocks.map((x) => [x.type, x.text])).toEqual([["heading", "New beans from Coorg"], ["text", "Come and taste them this week."], ["offer", "₹499 for 500 g"], ["button", "See more"]]);
    expect(emailByRules({ ...b, about: "Diwali sale" }).content.blocks[1]!.text).toBe("Diwali sale"); expect(emailBriefSchema.safeParse({ ...b, link: "javascript:x" }).success).toBe(false); expect(emailProblems(e, true)).toEqual([]); expect(emailProblems({ subject: "", content: { blocks: [emailBlock("image"), emailBlock("button")] } }, false)).toHaveLength(5);
  });
  it("fills each ready-made design from the same words, leaving pictures to choose", () => {
    const b = emailBriefSchema.parse({ about: "New beans from Coorg. Come and taste them this week.", offer: "₹499", link: "https://k.in", language: "en" }), types = (design: keyof typeof EMAIL_DESIGNS, x = {}) => emailByRules({ ...b, ...x, design }).content.blocks.map((v) => v.type);
    expect(b.design).toBe("simple"); expect(types("offer")).toEqual(["offer", "button", "divider", "heading", "text"]); expect(emailByRules({ ...b, design: "letter" }).content.blocks[0]!.text).toBe("Hi {name},"); expect(emailByRules({ ...b, design: "letter" }).content.blocks[1]!.text).toBe(b.about); expect(types("letter", { language: "ta" })).toEqual(["text", "offer", "button"]); expect(types("news", { offer: "", link: "" })).toEqual(["image", "heading", "text", "divider", "heading", "text", "divider", "heading", "text"]);
    for (const d of Object.keys(EMAIL_DESIGNS) as (keyof typeof EMAIL_DESIGNS)[]) expect(emailByRules({ ...b, design: d }).content.blocks.length).toBeLessThanOrEqual(20);
  });
});
