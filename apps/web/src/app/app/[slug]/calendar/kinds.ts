export const ENTRY_KINDS = { campaign: "Campaign", event: "Event", meeting: "Meeting", deadline: "Deadline" } as const;
export type EntryKind = keyof typeof ENTRY_KINDS;
