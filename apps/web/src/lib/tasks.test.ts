import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderEmail } from "./email/templates";
import { describeNotice, knownEvents } from "./notices";
import { due, mentioned, withNames } from "./tasks";
it("says when a task is due", () => {
  expect(["2027-01-01", "2027-01-02", "2026-12-31", "2027-01-09", "2026-12-25"].map((d) => due(d, "2027-01-01"))).toEqual([{ text: "Today", late: false }, { text: "Tomorrow", late: false }, { text: "Yesterday", late: true }, { text: "9 Jan", late: false }, { text: "25 Dec 2026", late: true }]);
  expect(due(null, "2027-01-01")).toBeNull();
});
it("finds the people mentioned in a comment", () => {
  const p = [{ id: "a".repeat(36), name: "Priya" }, { id: "b".repeat(36), name: "Priya Nair" }, { id: "c".repeat(36), name: "A. (Raj)" }, { id: "d".repeat(36), name: "Priya Nair" }];
  expect(withNames("Ask @Priya Nair, not @Priya.", ["Priya", "Priya Nair"])).toEqual([{ text: "Ask ", who: false }, { text: "@Priya Nair", who: true }, { text: ", not ", who: false }, { text: "@Priya", who: true }, { text: ".", who: false }]); expect(withNames("Hi", [])).toEqual([{ text: "Hi", who: false }]);
  expect(mentioned("@A. (Raj) and @Priya", p, [])).toEqual([p[0]!.id, p[2]!.id]); expect(mentioned("@Priya Nair", p, [`${p[3]!.id} Priya Nair`, `${p[0]!.id} Priya`])).toEqual([p[3]!.id]); expect(mentioned("@Priya Nair", p, [])).toEqual([p[1]!.id, p[3]!.id]); expect(mentioned("Priya and @Someone", p, [])).toEqual([]);
});
describe("notifications", () => {
  const dir = new URL("../../../../supabase/migrations/", import.meta.url); const all = readdirSync(dir).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
  it("has words for every event the database can send, and an email for every template", () => {
    const events = new Set([...all.matchAll(/notify(?:_task)?\([^;]*?'((?:visit|task|approval|post|automation|support)_[a-z]+)'/g)].map((m) => m[1]!)); expect(events.size).toBeGreaterThan(5);
    for (const e of [...events, ...[...all.matchAll(/perform app\.email_owners\([a-z_.]+, [^,]+, '([a-z_]+)'/g)].map((m) => m[1]!)]) expect(knownEvents, e).toContain(e);
    const v = { slug: "x", title: "T", name: "N", ends_at: "2027-01-01T00:00:00Z", total_minor: 100, currency: "INR", due: "2027-01-01", at: "2027-01-01T00:00:00Z", limit_minor: 100 };
    for (const e of ["automation_message", "automation_failed", "autopilot_stopped", "task_assigned", "task_due", "approval_requested", "approval_decided", "lead_new", "lead_follow_up", "visit_booked", "visit_given", "visit_moved", "visit_cancelled", "booking_booked", "booking_moved", "booking_cancelled", "booking_reminder", "post_due", "support_reply", "support_solved", "support_ticket", "support_message", "support_assigned", "support_late", "chat_needs_person", "ad_attention", "page_reported", "page_taken_down", "page_allowed", "page_address_ready", "page_address_on", "page_address_off", "autopay_on", "autopay_soon", "autopay_failed", "autopay_limit", "autopay_stopped"]) expect(renderEmail(e, v, { product: "P", siteUrl: "https://x.test" }).subject.length, e).toBeGreaterThan(5);
    for (const e of knownEvents) expect(describeNotice(e, v).text, e).not.toMatch(/undefined|null|Invalid/);
  });
  it("never breaks on an event it doesn’t know", () => { expect(describeNotice("later_thing", null).text).toBe("Something changed"); });
});
