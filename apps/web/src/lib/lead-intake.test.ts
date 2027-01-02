import { describe, expect, it } from "vitest";
import { fromGoogle, fromSystem } from "./lead-intake";
const col = (column_id: string, string_value: string, column_name = "") => ({ column_id, string_value, column_name });
describe("leads from other systems", () => {
  it("reads a Google lead form, keeping every answer", () => {
    expect(fromGoogle({ lead_id: "L1", google_key: "k", campaign_id: 123, is_test: false, api_version: "1.0", user_column_data: [col("FULL_NAME", "Ravi Kumar"), col("PHONE_NUMBER", "+919840012345"), col("EMAIL", "r@example.com"), col("CITY", "Chennai"), col("how_many_rooms", "2 BHK", "How many rooms?")] }))
      .toEqual({ key: "k", external: "L1", from: "google_ads", test: false, consent: "Sent their details through a Google lead form", message: "How many rooms?: 2 BHK", lead: { name: "Ravi Kumar", phone: "+919840012345", email: "r@example.com", city: "Chennai", interest: "", campaign: "Google campaign 123" } });
    expect(fromGoogle({ is_test: true, user_column_data: [col("FIRST_NAME", "A"), col("LAST_NAME", "B"), col("WORK_EMAIL", "w@example.com")] })).toMatchObject({ test: true, lead: { name: "A B", email: "w@example.com" } }); expect(fromGoogle({ user_column_data: [col("EMAIL", "only@example.com")] })!.lead.name).toBe("only@example.com");
  });
  it("refuses what isn’t a lead, and ignores unexpected shapes", () => {
    for (const bad of [null, [], "x", 1, {}, { user_column_data: "x" }]) expect(fromGoogle(bad)).toBeNull(); expect(fromGoogle({ google_key: {}, user_column_data: [null, 1, col("EMAIL", "")] })).toMatchObject({ key: "", lead: { name: "" } });
    for (const bad of [null, [], "x"]) expect(fromSystem(bad)).toBeNull(); expect(fromSystem({ name: { a: 1 }, phone: 9840012345, test: "true", id: 7 })).toMatchObject({ external: "7", test: false, consent: "", lead: { name: "", phone: "9840012345" } });
  });
});
