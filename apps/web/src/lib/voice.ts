export const LANGUAGES: Record<string, string> = { en: "English", ta: "Tamil", hi: "Hindi" };
/** What the browser calls each language when it reads aloud. */
export const SPEECH: Record<string, string> = { en: "en-IN", ta: "ta-IN", hi: "hi-IN" };
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const OUTCOMES: Record<string, string> = { completed: "Finished", person: "Wants a person", stop: "Don’t call again", hung_up: "Hung up", too_long: "Ran out of time" };
export const BLOCKERS: Record<string, string> = {
  stopped: "All calls are stopped.", off: "This assistant is switched off.", no_phone: "The lead has no phone number.", blocked: "Their number is on your do-not-call list.",
  declined: "They asked not to be contacted.", no_consent: "There’s no record that they agreed to be contacted.", hours: "It was outside your calling hours.",
};
export const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;
export const talkTime = (seconds: number) => { const s = Math.round(seconds), m = Math.floor(s / 60); return m ? `${m} min ${s % 60} s` : `${s} s`; };
