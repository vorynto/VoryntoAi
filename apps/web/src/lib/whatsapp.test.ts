import { describe, expect, it } from "vitest";
import { blanks, fillTemplate, readWebhook, REASONS, sendError, templateReason } from "./whatsapp";
const hook = (value: object, field = "messages") => ({ object: "whatsapp_business_account", entry: [{ id: "1", changes: [{ field, value: { messaging_product: "whatsapp", metadata: { display_phone_number: "1", phone_number_id: "555" }, ...value } }] }] });
const at = { timestamp: "1767000000" };
describe("WhatsApp webhooks", () => {
  it("reads text, taps, captions and customers who hide their number", () => {
    const r = readWebhook(hook({ contacts: [{ profile: { name: "Meena" }, wa_id: "919840012345", user_id: "IN.1" }], messages: [
      { ...at, id: "a", from: "919840012345", from_user_id: "IN.1", type: "text", text: { body: "Hi" } }, { ...at, id: "b", from_user_id: "IN.2", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "x", title: "Yes" } } },
      { ...at, id: "c", from: "919840012345", type: "image", image: { id: "m", caption: "This one" } }, { ...at, id: "d", from: "919840012345", type: "reaction", reaction: { emoji: "👍" } }, { nonsense: true }, { ...at, id: "e", type: "text", text: { body: "from nobody" } }] }))!;
    expect(r.messages).toMatchObject([{ to: "555", id: "a", name: "Meena", phone: "919840012345", contact: "IN.1", kind: "text", body: "Hi", at: "2025-12-29T09:20:00.000Z" }, { id: "b", phone: null, contact: "IN.2", kind: "text", body: "Yes" }, { id: "c", kind: "image", body: "This one" }]);
  });
  it("reads delivery news", () => { expect(readWebhook(hook({ statuses: [{ id: "a", status: "played" }, { id: "b", status: "failed", errors: [{ code: 131047 }] }, { id: "c", status: "new" }] }))!.deliveries).toEqual([{ id: "a", status: "read", error: null }, { id: "b", status: "failed", error: "meta:131047" }]); });
  it("ignores other webhooks", () => { expect(readWebhook({ object: "page", entry: [] })).toBeNull(); expect(readWebhook(hook({}, "account_update"))).toEqual({ messages: [], deliveries: [], templates: [] }); });
  it("reads template news", () => {
    const t = { message_template_id: 77, message_template_name: "order_ready", message_template_language: "en-US" };
    expect(readWebhook(hook({ ...t, event: "REJECTED", reason: "SCAM", message_template_category: "UTILITY" }, "message_template_status_update"))!.templates).toEqual([{ waba: "1", id: "77", name: "order_ready", status: "REJECTED", category: "UTILITY", reason: "SCAM" }]);
    expect(readWebhook(hook({ ...t, previous_category: "UTILITY", new_category: "MARKETING" }, "template_category_update"))!.templates).toMatchObject([{ status: "", category: "MARKETING", reason: "" }]); expect(readWebhook(hook({ ...t, new_category: "UTILITY", correct_category: "MARKETING" }, "template_category_update"))!.templates).toMatchObject([{ category: "UTILITY" }]);
  });
  it("fills in blanks", () => { expect(blanks("Hi {{2}} {{1}} {{1}}")).toEqual([1, 2]); expect(fillTemplate("Hi {{1}}, {{2}}", ["Asha", " "])).toBe("Hi Asha, {{2}}"); expect(fillTemplate("{{1}} {{2}}", ["{{2}}", "x"])).toBe("{{2}} x"); for (const r of ["SCAM", "meta:2388299", "meta:1"]) expect(templateReason(r)).toMatch(/\.$/); expect(templateReason("")).toBe(""); });
  it("has words for every reason and error", () => { for (const r of ["asked", "unsure", "no_ai", "failed", "media", "late", "opted_out", "limit", "not_sent"]) expect(REASONS[r]).toBeTruthy(); for (const c of ["unsure", "too_late", "meta:131047", "meta:190", "meta:1", null]) expect(sendError(c)).toMatch(/\.$/); });
});
