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
  ASSET_IN_USE: "This image is used in a poster, post or landing page, so it can’t be deleted.",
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
  LEAD_NAME_REQUIRED: "Enter a name.",
  LEAD_CONTACT_REQUIRED: "Enter a phone number or an email address.",
  INVALID_PHONE: "Check the phone number. It should have 7 to 15 digits.",
  INVALID_EMAIL: "Check the email address.",
  INVALID_LEAD_VALUE: "Enter the value as an amount in rupees.",
  INVALID_LEAD: "Something here is too long, or isn’t in the expected format.",
  LEAD_HELD: "This person is already a lead that someone else is handling. Ask a manager.",
  LEAD_CLOSED: "This lead is closed. Move it to an open stage first.",
  LOST_REASON_REQUIRED: "Say in a few words why it was lost.",
  INVALID_ASSIGNEE: "That person can’t be given these leads. Check their role and brand access.",
  INVALID_FOLLOW_UP: "Choose a time from now up to two years ahead.",
  NOTE_REQUIRED: "Write the note first.",
  IMPORT_SIZE: "Import between 1 and 1,000 rows at a time.",
  INVALID_STAGES: "Keep 1 to 13 open stages, each with a different name of up to 40 characters.",
  INVALID_LEAD_FORM: "Use up to 20 choices of 200 characters each, and at most 100 forms.",
  CONSENT_REQUIRED: "Tick the box so we may contact you.",
  PAGE_NAME_REQUIRED: "Give the page a name of up to 120 characters.",
  PAGE_ADDRESS_TAKEN: "That address is already in use. Try adding your business name or city.",
  INVALID_PAGE_ADDRESS: "Use 3 to 60 small letters, numbers and single dashes for the address.",
  PAGE_LIVE: "Take the page offline before you change its address, so shared links don’t break by surprise.",
  TOO_MANY_PAGES: "This workspace has 200 pages. Delete one you no longer need.",
  INVALID_PAGE: "Something on this page is too long, or can’t be saved. Shorten the last thing you changed and try again.",
  INVALID_PAGE_LINK: "Button links need a full web address that starts with https://",
  PAGE_FORM_NOT_FOUND: "That enquiry form belongs to another brand. Choose one of this brand’s forms.",
  PAGE_HEADING_REQUIRED: "Write a heading for the first section before you publish.",
  PAGE_FORM_REQUIRED: "Choose an enquiry form for the enquiry section, or remove that section.",
  PAGE_BUTTON_EMPTY: "One of your buttons has no words, or nowhere to go. Finish it, or set it to No button.",
  PAGE_BUTTON_NO_FORM: "A button points to the enquiry form, but this page has none. Add an enquiry section.",
  TESTIMONIALS_UNCONFIRMED: "Confirm that the customer comments are real and that you may use them.",
  INVALID_PERIOD: "Choose up to a year, ending today or earlier.",
  INVALID_SPEND_DATES: "Choose up to a year, from the last three years, ending today or earlier.",
  INVALID_SPEND_AMOUNT: "Enter an amount from ₹0.01 to ₹100 crore.",
  TOO_MANY_SPENDS: "This workspace has 5,000 entries. Combine or delete some older ones.",
  TASK_TITLE_REQUIRED: "Say what needs doing, in up to 160 characters.",
  TASK_DUE_REQUIRED: "A repeating task needs a due date to count from.",
  INVALID_TASK_DUE: "Choose a due date from the last year up to five years ahead.",
  INVALID_TASK_ASSIGNEE: "That person can’t see this brand. Choose someone else, or change their brand access.",
  INVALID_TASK: "That change can’t be saved. Refresh the page and try again.",
  TOO_MANY_TASKS: "This workspace has 5,000 open tasks. Finish or delete some first.",
  COMMENT_REQUIRED: "Write the comment first.",
  AUTOMATION_NAME: "Give the automation a name.",
  AUTOMATION_STEPS: "Add between 1 and 20 steps.",
  AUTOMATION_TRIGGER: "Finish choosing when this should start.",
  AUTOMATION_BRAND: "You can only see some brands, so choose one of them.",
  AUTOMATION_LEAD_BRAND: "That lead belongs to another brand. Choose a lead from this automation’s brand.",
  AUTOMATION_OWNER: "Whoever turned this on no longer has the access this step needs. Someone with access can turn it on again.",
  AUTOMATION_STAGE: "The stage this step uses was removed. Choose another.",
  TOO_MANY_AUTOMATIONS: "A workspace can have 50 automations. Delete one you no longer use.",
  NO_SUBSCRIPTION: "This workspace has no subscription yet.",
};
const steps: Record<string, string> = { text: "write what it should say.", number: "enter a time in the allowed range.", person: "choose who. The person chosen before may have left.", stage: "choose a stage.", condition: "finish the condition.", last: "nothing comes after this, so add a step or remove it.", no_lead: "this needs a lead, and a timed automation has none." };
const features: Record<string, string> = { automation_runs: "automation runs", brands: "brands", projects: "projects", users: "team members", poster_generations: "posters", storage_mb: "storage space", scheduled_posts: "scheduled posts", ai_credits: "AI credits", leads: "new leads", landing_pages: "live landing pages" };
/** Errors that name the channel they are about. */
const channel: Record<string, (name: string) => string> = {
  MEDIA_REQUIRED: (n) => `${n} needs a picture. Choose one and save before you send this for approval.`, CAPTION_REQUIRED: (n) => `Write a caption for ${n}, or add a picture.`, CAPTION_TOO_LONG: (n) => `The ${n} caption is too long. Shorten it and save.`,
};

export function errorMessage(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? "";
  const code = m.split(":")[0] ?? "";
  if (messages[code]) return messages[code];
  if (channel[code]) return channel[code](m.split(":")[1] ?? "This channel");
  if (code === "AUTOMATION_STEP") { const [, n, why] = m.split(":"); return `Step ${n}: ${steps[why ?? ""] ?? "this can’t run as it is."}`; }
  if (code === "STAGE_IN_USE") return `Move the leads out of ${m.slice(code.length + 1)} before you remove it.`;
  if (code === "LIMIT_REACHED") return `You’ve used all the ${features[m.split(":")[1] ?? ""] ?? "allowance"} in your plan. Upgrade or buy an add-on to add more.`;
  if (code === "FEATURE_LOCKED") return "Your subscription doesn’t currently allow this. Check Billing.";
  if (m.startsWith("FORBIDDEN:cannot_grant")) return "You can’t give someone a permission you don’t have yourself.";
  if (code === "FORBIDDEN" || e?.code === "42501") return "You don’t have access to do that.";
  if (e?.code === "23505") return "That name is already in use.";
  if (e?.code === "23514") return "One of the values isn’t in the expected format. Check and try again.";
  console.error("Unhandled database error", { code: e?.code, message: m });
  return "Something went wrong on our side. Try again in a moment.";
}
