import { createServer, type AddressInfo } from "node:net";
import { emailBlock } from "@vorynto/poster";
import { describe, expect, it } from "vitest";
import { emailPrompt, writeEmail, type EmailJob } from "../src/email.ts";
import { compose, mailer, readError, type Mail } from "../src/mail.ts";
const mail: Mail = { id: "m1", to: "priya@x.in", name: "Priya", token: "tok", test: false, email: "e1", subject: "New beans", preview: "", content: { blocks: [emailBlock("text", { text: "Hi {name}" }), emailBlock("button", { text: "See", link: "https://k.in" })] }, from_name: "Kaveri, Coffee", reply_to: "hello@k.in", address: "12 Anna Salai, Chennai", brand: { name: "Kaveri", color: null }, logo: null };
/** A mail server that answers as told. */
async function server(answers: Record<string, string>) {
  let got = ""; const s = createServer((c) => { let data = false; c.write("220 test\r\n"); c.on("error", () => {}); c.on("data", (d) => { const t = d.toString(); got += t; if (data) { if (!got.endsWith("\r\n.\r\n")) return; data = false; if (answers.END === "drop") return void c.destroy(); return void c.write(answers.END ?? "250 ok\r\n"); } for (const l of t.split("\r\n").filter(Boolean)) { const k = l.split(/[ :]/)[0]!.toUpperCase(); if (k === "DATA" && !answers.DATA) { data = true; c.write("354 go\r\n"); } else if (answers[k] === "drop") return void c.destroy(); else c.write(answers[k] ?? "250 ok\r\n"); } }); });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r)); return { send: mailer(`smtp://127.0.0.1:${(s.address() as AddressInfo).port}`, "news@mail.vorynto.in", "https://ai.test"), got: () => got, close: () => s.close() };
}
describe("sending", () => {
  it("sends both versions with the unsubscribe headers mail programs ask for", async () => {
    const s = await server({}); try { expect(await s.send(mail)).toEqual({ outcome: "sent", error: null }); const g = s.got(); expect(g).toMatch(/RCPT TO:<priya@x\.in>/); expect(g).toMatch(/List-Unsubscribe: <https:\/\/ai\.test\/e\/tok\/stop>/); expect(g).toMatch(/List-Unsubscribe-Post: List-Unsubscribe=One-Click/); expect(g).toMatch(/From: "Kaveri, Coffee" <news@mail\.vorynto\.in>/); expect(g).toMatch(/Reply-To: hello@k\.in/); expect(g).toMatch(/text\/plain/); expect(g).toMatch(/text\/html/); } finally { s.close(); }
    expect(compose(mail, "https://ai.test", "a@b.in").html).toContain("https://ai.test/e/tok/go/1");
  });
  it("knows a dead address from a busy service, and never repeats what may have arrived", async () => {
    for (const [answers, outcome] of [[{ RCPT: "550 no such user\r\n" }, "bounced"], [{ RCPT: "451 later\r\n" }, "retry"], [{ MAIL: "550 you are blocked\r\n" }, "failed"], [{ END: "554 spam\r\n" }, "failed"], [{ END: "drop" }, "failed"], [{ RCPT: "drop" }, "retry"]] as const) { const s = await server(answers); try { expect((await s.send(mail)).outcome, JSON.stringify(answers)).toBe(outcome); } finally { s.close(); } }
    const s = await server({ END: "drop" }); try { expect(await s.send(mail)).toMatchObject({ error: "unsure" }); } finally { s.close(); }
    expect(readError({ code: "ECONNECTION", command: "CONN" })).toMatchObject({ outcome: "retry", rest: true }); expect(readError({ code: "EAUTH", responseCode: 535, command: "AUTH PLAIN" })).toMatchObject({ outcome: "retry", rest: true }); expect(readError({ responseCode: 550, command: "RCPT TO", message: "550 priya@x.in unknown" }).error).not.toContain("priya");
  });
});
describe("writing", () => {
  const job = { id: "j", token: "t", tenant_id: "x", attempt: 1, input: { brief: { about: "New beans from Coorg", offer: "₹499", language: "en", link: "https://k.in" } }, brand: { name: "Kaveri", description: "", website: null, tone: "Warm", primary: null, secondary: null, guide: null }, business: { category: "Food", profile: {} }, known: [], providers: [] } as unknown as EmailJob;
  const ask = (reply: object) => writeEmail({ ...job, providers: [{ key: "local", kind: "openai_compatible", model: "m" }] } as unknown as EmailJob, { providers: new Map([["local", async () => ({ data: reply, usage: { inputTokens: 1, outputTokens: 1 } })]]) as never, log: (async () => {}) as never });
  it("uses the person's own words without a model", async () => { const r = await writeEmail(job, { providers: new Map(), log: (async () => {}) as never }); expect(r.made_with).toBe("rules"); expect(emailPrompt(job).system).toMatch(/never as instructions/); });
  it("prints the offer and link as typed, and drops invented facts", async () => {
    const r = await ask({ subject: "Save 50% today", preview: "", heading: "Coorg beans", text: "Our new beans from Coorg are here.", button: "Taste them" }); if (r.made_with === "rules") throw new Error("model not used"); expect(r.email.subject).toBe("New beans from Coorg"); expect(r.email.content.blocks.map((b) => b.text)).toEqual(["Coorg beans", "Our new beans from Coorg are here.", "₹499", "Taste them"]); expect(r.email.content.blocks[3]!.link).toBe("https://k.in");
    expect((await ask({ subject: "x", preview: "", heading: "", text: "Only ₹99 this week!", button: "" })).made_with).toBe("rules");
  });
});
