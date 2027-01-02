import { describe, expect, it } from "vitest";
import { calendarFile, readHours, visitState, whenLong, whereFor } from "./appointments";
describe("appointments", () => {
  it("are written in India time", () => { expect(whenLong("2027-01-04T19:30:00Z")).toMatch(/^Tuesday,? 5 January 2027, 1:00 am$/i); });
  it("say where to be, and nothing that wasn't typed", () => {
    expect(whereFor("visit", "12 Anna Salai")).toBe("12 Anna Salai"); expect(whereFor("phone", "")).toBe("By phone. We’ll call the number you gave."); expect(whereFor("video", "meet.example/x")).toBe("Video call: meet.example/x"); expect(whereFor("customer", "")).toBe("At your place");
  });
  it("ask how it went only once they've begun", () => {
    const now = Date.parse("2027-01-05T05:00:00Z"), at = (starts_at: string, status = "booked") => visitState({ starts_at, status }, now); expect(at("2027-01-05T05:01:00Z")).toMatchObject({ label: "Booked", ask: false }); expect(at("2027-01-05T05:00:00Z")).toMatchObject({ ask: true }); expect(at("2027-01-01T05:00:00Z", "missed").label).toBe("Didn’t come");
  });
  it("read the opening hours, and pass on half an opening so it can be refused", () => {
    const f: Record<string, string> = { "a-from-1": "10:00", "a-to-1": "13:00", "b-from-1": "14:00", "b-to-1": "18:00", "a-from-7": "10:00" }; expect(readHours((k) => f[k] ?? "")).toEqual([{ day: 1, from: "10:00", to: "13:00" }, { day: 1, from: "14:00", to: "18:00" }, { day: 7, from: "10:00", to: "" }]);
  });
  it("make a calendar file that other calendars can read, with nothing smuggled in", () => {
    const f = calendarFile({ id: "1", title: "Visit, now\r\nBEGIN:VALARM", brand: "அன்பு இல்லம் கட்டுமான நிறுவனம்", starts_at: "2027-01-05T04:30:00+00:00", ends_at: "2027-01-05T05:00:00+00:00", where: "A; B", url: "https://x.test/visit/1" }); expect(f).toContain("DTSTART:20270105T043000Z\r\n"); expect(f).toContain("LOCATION:A\\; B"); expect(f).not.toMatch(/^BEGIN:VALARM/m);
    for (const line of f.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75); expect(f.replace(/\r\n /g, "")).toContain("SUMMARY:Visit\\, now\\nBEGIN:VALARM with அன்பு இல்லம் கட்டுமான நிறுவனம்");
  });
});
