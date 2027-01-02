/** Why autopilot left something to a person. */
export const HELD: Record<string, string> = {
  offer: "It mentions an offer, so a person decides.", words: "It uses a word on your list.", channel: "It’s for a channel autopilot may not use.", picture: "It needs a picture.", long: "The words are too long for one of the channels.", words_missing: "It has no words yet.",
  writing: "The words couldn’t be written.", late: "Its time passed before it was ready.", plan: "This week’s plan couldn’t be made. It tries again for the next week.", ideas: "Some days have no idea yet. Write one, or skip the day.", limit: "Some posts couldn’t be made. Open the plan to see why.",
};
export const STOPPED: Record<string, string> = { person: "Someone in your team stopped it.", plan: "It’s no longer part of your plan.", permission: "The person who switched it on can’t approve posts any more. Someone else can switch it on.", brand: "The brand isn’t active." };
