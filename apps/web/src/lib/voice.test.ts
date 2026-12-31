import { expect, it } from "vitest";
import { BLOCKERS, hourName, OUTCOMES, talkTime } from "./voice";
it("names hours and lengths the way people say them", () => { expect([10, 12, 13, 21].map(hourName)).toEqual(["10 am", "12 pm", "1 pm", "9 pm"]); expect([8.4, 60, 125].map(talkTime)).toEqual(["8 s", "1 min 0 s", "2 min 5 s"]); });
it("has words for everything the database can say", () => { for (const k of ["stopped", "off", "no_phone", "blocked", "declined", "no_consent", "hours"]) expect(BLOCKERS[k]).toMatch(/\.$/); for (const k of ["completed", "person", "stop", "hung_up", "too_long"]) expect(OUTCOMES[k]).toBeTruthy(); });
