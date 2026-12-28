/** Turns coded database errors into something a person can act on. Unknown errors never leak details. */
const messages: Record<string, string> = {
  EMAIL_NOT_VERIFIED: "Confirm your email address first. Check your inbox for the link.",
  COMPANY_REQUIRED: "Enter your company name.",
  PLAN_NOT_AVAILABLE: "That plan is no longer on sale. Choose another from the pricing page.",
  TRIAL_NOT_AVAILABLE: "This plan has no free trial.",
  TRIAL_ALREADY_USED: "You have already used your free trial. Choose a plan to continue.",
  ALREADY_SUBSCRIBED: "This company already has an active subscription. Change it from Billing.",
  NOT_AN_UPGRADE: "This plan costs less than your current one, so the change is scheduled for your next renewal instead.",
  NOT_CHANGEABLE: "Your subscription can’t be changed in its current state. Renew it first.",
  NOT_RENEWABLE: "This subscription can’t be renewed. Choose a plan to start again.",
  RENEWAL_TOO_EARLY: "It’s too early to renew. Renewal opens 30 days before the period ends, or on the end date if a plan change is scheduled.",
  SAME_PLAN: "You’re already on this plan.",
  ADDON_NOT_AVAILABLE: "That add-on is no longer on sale.",
  ADDON_NOT_RELEASED: "This add-on goes on sale when its module is released.",
  ADDON_INCOMPATIBLE: "This add-on needs a module your plan doesn’t include.",
  ADDON_ALREADY_ACTIVE: "Your plan already includes this.",
  COUPON_INVALID: "That coupon code isn’t valid for this plan.",
  COUPON_EXHAUSTED: "That coupon has been fully redeemed.",
  COUPON_ALREADY_USED: "Your company has already used that coupon.",
  COUPON_NOT_APPLICABLE: "Coupons only apply to a first purchase.",
  TENANT_SUSPENDED: "This workspace is suspended. Contact support.",
  INVITATION_INVALID: "This invitation has expired or was withdrawn. Ask for a new one.",
  INVITATION_EMAIL_MISMATCH: "This invitation was sent to a different email address. Sign in with that address to accept it.",
  ALREADY_MEMBER: "That person is already in this workspace.",
  ROLE_IN_USE: "Move everyone off this role before deleting it.",
  OWNER_PROTECTED: "The owner’s access can’t be changed here.",
  CANNOT_EDIT_SELF: "You can’t change your own access. Ask another administrator.",
  REASON_REQUIRED: "Add a short reason. It is kept in the audit log.",
  INVALID_END_DATE: "Choose an end date in the future.",
  PRICE_REQUIRED: "This plan has no list price, so enter the agreed amount.",
  MODULE_NOT_RELEASED: "This module hasn’t been released yet.",
  BRAND_NOT_ACTIVE: "That brand is archived. Restore it first, or choose another.",
  INVALID_BRIEF: "Describe the poster in 5 to 600 characters.",
  ASSET_NOT_FOUND: "One of the images no longer exists. Choose another.",
  ASSET_IN_USE: "This image is used in a poster or post, so it can’t be deleted.",
  TOO_MANY_JOBS: "Five pieces of work are already in progress. Wait for one to finish.",
  DESIGN_BUSY: "This poster can’t be changed right now. Refresh the page to see where it is.",
  EDIT_CONFLICT: "Someone else changed this after you opened it. Refresh the page to see the latest version.",
  TOO_MANY_VERSIONS: "This has reached 200 saved versions. Make a new one to continue.",
  INVALID_DOCUMENT: "This poster has something we can’t save. Undo your last change and try again.",
  NOT_CANCELLABLE: "This has already finished.",
  NOT_APPROVED: "This poster needs approval before it can be downloaded.",
  CHANNEL_REQUIRED: "Choose at least one channel.",
  INVALID_POST: "This post has something we can’t save. Check the captions and channels, then try again.",
  INVALID_POST_BRIEF: "Describe the post in 5 to 1,000 characters.",
  INVALID_POST_TIME: "Choose a time from now up to a year ahead.",
  POSTER_NOT_APPROVED: "That poster needs approval before it can go in a post.",
  POST_CLOSED: "This post can’t be changed right now. Refresh the page to see where it is.",
  POST_NOT_APPROVED: "This post needs approval first.",
  ALREADY_DECIDED: "Someone has already answered this request, or it was withdrawn.",
  MODEL_REQUIRED: "Enter the model name before turning this provider on.",
  NO_SUBSCRIPTION: "This workspace has no subscription yet.",
};
const features: Record<string, string> = { brands: "brands", projects: "projects", users: "team members", poster_generations: "posters", storage_mb: "storage space", scheduled_posts: "scheduled posts", ai_credits: "AI credits" };
/** Errors that name the channel they are about. */
const channel: Record<string, (name: string) => string> = {
  MEDIA_REQUIRED: (n) => `${n} needs a picture. Choose one and save before you send this for approval.`, CAPTION_REQUIRED: (n) => `Write a caption for ${n}, or add a picture.`, CAPTION_TOO_LONG: (n) => `The ${n} caption is too long. Shorten it and save.`,
};

export function errorMessage(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? "";
  const code = m.split(":")[0] ?? "";
  if (messages[code]) return messages[code];
  if (channel[code]) return channel[code](m.split(":")[1] ?? "This channel");
  if (code === "LIMIT_REACHED") return `You’ve used all the ${features[m.split(":")[1] ?? ""] ?? "allowance"} in your plan. Upgrade or buy an add-on to add more.`;
  if (code === "FEATURE_LOCKED") return "Your subscription doesn’t currently allow this. Check Billing.";
  if (m.startsWith("FORBIDDEN:cannot_grant")) return "You can’t give someone a permission you don’t have yourself.";
  if (code === "FORBIDDEN" || e?.code === "42501") return "You don’t have access to do that.";
  if (e?.code === "23505") return "That name is already in use.";
  if (e?.code === "23514") return "One of the values isn’t in the expected format. Check and try again.";
  console.error("Unhandled database error", { code: e?.code, message: m });
  return "Something went wrong on our side. Try again in a moment.";
}
