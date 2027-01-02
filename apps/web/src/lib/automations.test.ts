import { expect, it } from "vitest";
import { editList, inOrder, STARTERS, toNodes, toSteps } from "./automations";
const flat = [{ type: "note", text: "a" }, { type: "split", field: "source" }, { type: "task", text: "b" }, { type: "otherwise" }, { type: "note", text: "c" }, { type: "merge" }, { type: "note", text: "d" }];
it("draws paths as branches, and stores them as one list again", () => {
  const n = toNodes(flat); expect(n.map((s) => s.type)).toEqual(["note", "split", "note"]); expect([n[1]!.yes!.length, n[1]!.no!.length]).toEqual([1, 1]); expect(JSON.parse(JSON.stringify(toSteps(n)))).toEqual(flat); expect(inOrder(n).map((s) => s.text)).toEqual(["a", undefined, "b", "c", "d"]);
  for (const s of STARTERS) expect(JSON.parse(JSON.stringify(toSteps(toNodes(s.draft.steps))))).toEqual(s.draft.steps);
});
it("changes only the list a step is in", () => {
  const n = toNodes(flat), b = n[1]!.yes![0]!; expect(inOrder(editList(n, b.key, null, (l) => l.filter((x) => x.key !== b.key))).map((s) => s.text)).toEqual(["a", undefined, "c", "d"]);
  expect(editList(n, n[1]!.key, "no", (l) => [...l, { type: "wait", key: 99 }])[1]!.no!.map((s) => s.type)).toEqual(["note", "wait"]); expect(editList(n, null, null, (l) => l.slice(1))).toHaveLength(2);
});
