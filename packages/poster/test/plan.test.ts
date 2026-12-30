import { describe, expect, it } from "vitest";
import { findDay, moment, planByRules, stepDetails, type PlanStep } from "../src/plan.ts";

const now = new Date("2026-12-30T05:00:00Z"); // a Wednesday in India
const plan = (r: string) => planByRules(r, now);
const short = (s: PlanStep) => { const d = s.details as { brief?: { message: string; offer: string; when: string; language: string; objective: string }; format?: string; channels?: string[]; at?: string | null; due?: string; from?: string }; return [s.kind, s.title, d.at ?? d.due ?? d.from ?? null]; };

describe("planning without AI", () => {
  it("splits a request into steps, and shares the subject when it is only said once", () => {
    expect(plan("Make a Diwali poster and a post for Friday").steps.map(short)).toEqual([["poster", "Diwali", null], ["post", "Diwali", "2027-01-01T04:30:00.000Z"]]);
    expect(plan("make a poster for our new filter coffee, a post for Instagram and LinkedIn on 5 January at 6 pm, and remind me to call the printer tomorrow").steps.map(short))
      .toEqual([["poster", "New filter coffee", null], ["post", "New filter coffee", "2027-01-05T12:30:00.000Z"], ["task", "Call the printer", "2026-12-31"]]);
  });
  it("makes several, keeps “tea and coffee” together, and copies the offer as typed", () => {
    const p = plan("Create five posters about tea and coffee with 20% off").steps; expect(p).toHaveLength(5);
    expect(p[1]).toMatchObject({ title: "Tea and coffee 2", details: { format: "instagram_square", brief: { message: "Tea and coffee", offer: "20% off", objective: "offer" } } });
    expect(plan("make 40 posters about coffee").steps).toHaveLength(10); expect(plan("make 15 August poster").steps).toHaveLength(1);
  });
  it("prints a date only when the poster is about something on that date", () => {
    expect(plan("make a poster in Tamil for our hiring event on 15 August").steps[0]).toMatchObject({ details: { brief: { when: "15 August", language: "ta", objective: "hiring" } } });
    expect(plan("make a poster about coffee for Friday").steps[0]).toMatchObject({ details: { brief: { when: "" } } });
  });
  it("names what it can’t do, and adds nothing for a question", () => {
    expect(plan("Check our website and send an email to all customers")).toEqual({ steps: [{ kind: "site_check", title: "Check the website", details: {} }], elsewhere: ["email"] });
    expect(plan("Prepare a weekly report and follow up leads")).toEqual({ steps: [], elsewhere: ["report", "leads"] });
    expect(plan("What is our return policy?")).toEqual({ steps: [], elsewhere: [] });
  });
  it("every step it makes can be run, except one with nothing to say, which has to be filled in", () => {
    for (const s of plan("Make a Diwali poster, a post for Friday, add a meeting on Monday to the calendar, remind me to pay rent and check our website").steps) expect(stepDetails[s.kind].safeParse(s.details).success, s.kind).toBe(true);
    expect(stepDetails.post.safeParse(plan("Post").steps[0]!.details).success).toBe(false);
  });
  it("reads days the way people write them", () => {
    const d = (t: string) => findDay(t, "2026-12-30")?.day;
    expect(["today", "tomorrow", "day after tomorrow", "on Wednesday", "next Monday", "31st December", "Jan 5", "5 Jan 2028", "30 February", "soon"].map(d)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-06", "2027-01-04", "2026-12-31", "2027-01-05", "2028-01-05", undefined, undefined]);
    expect([moment("2026-12-30", "10:00", now), moment("2026-12-30", "18:00", now), moment(null, "10:00", now)]).toEqual([null, "2026-12-30T12:30:00.000Z", null]);
  });
});
