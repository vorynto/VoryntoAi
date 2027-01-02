export const agents: [string, string, string?][] = [
  ["Marketing Strategist", "Turns goals and budgets into a monthly plan"],
  ["Creative Director", "Sets the visual direction and reviews every concept"],
  ["Graphic Designer", "Builds posters and ad creatives in your brand", "module.poster_design"],
  ["Video Producer", "Writes the script and builds the scenes", "module.video_studio"],
  ["Content Writer", "Captions, articles and ad copy in your tone"],
  ["Social Media Manager", "Captions for each channel, planned on one calendar", "module.social"],
  ["Meta Ads Specialist", "Writes the ad for you to approve", "module.meta_ads"],
  ["Google Ads Specialist", "Writes search ads and suggests keywords", "module.google_ads"],
  ["SEO Specialist", "Audits the site and ranks the fixes", "module.seo"],
  ["Lead Manager", "Assigns enquiries and reminds you to follow up", "module.crm"],
  ["WhatsApp Assistant", "Answers customers from your saved facts", "module.whatsapp"],
  ["Voice Assistant", "Follows your call script and answers from saved facts", "module.voice"],
  ["Email Marketer", "Drafts emails for people who agreed", "module.email"],
  ["Analyst", "Explains what changed and why", "module.analytics"],
  ["Quality Reviewer", "Checks brand, claims and spelling before you see it"],
];
export const levels: [string, string][] = [
  ["Manual", "You do the work. The platform keeps it organised."],
  ["Assistant", "AI suggests. You do everything yourself."],
  ["With approval", "AI prepares the action and waits for your yes."],
  ["Controlled autopilot", "AI runs the activities you pre-approved, inside your limits."],
  ["Advanced autopilot", "AI manages whole workflows. High-risk actions still need approval."],
];
export const faqs: [string, string][] = [
  ["Which modules can I use today?", "Workspaces, brands, projects, team roles, billing and usage tracking are live. AI modules are released one at a time, and each service page shows its current status. Please check the status of the modules you need before you buy."],
  ["What happens when my trial ends?", "Your workspace becomes read-only. Nothing is deleted, and choosing a plan switches everything back on."],
  ["Can I change plan later?", "Yes. Upgrades start immediately and you pay only the difference for the time left. Downgrades start at your next renewal."],
  ["Is my data kept separate from other companies?", "Yes. Every record belongs to one company, and the database itself refuses requests from anyone else."],
  ["Does the price include advertising spend?", "No. Ad budgets, WhatsApp charges and call charges are separate from your subscription."],
  ["Will I be charged automatically?", "Only if you turn that on. Normally we email you before the period ends and you choose to renew. With automatic renewal, we email you the amount and date before each charge, and you can turn it off at any time."],
  ["Do you give GST invoices?", "Yes. Add your GSTIN at checkout and download invoices from Billing."],
];
export const legalVersion = "2026-12-draft-1";
export const legal: Record<string, { title: string; body: [string, string][] }> = {
  privacy: { title: "Privacy Policy", body: [["What we collect","Your name, email, phone number and company details, the content you add to your workspace, and technical records such as sign-in times and IP address."],["How we use it","To run your workspace, take payment, provide support and keep the service secure. We do not sell personal data."],["AI processing","Your company’s content is used only to produce results for your company. It is not used to train shared models unless you give separate written permission. Text you type in a brief, with your brand’s name, description and tone, is sent to an outside AI provider only if your company turns that on in Settings. The phone and website fields, logos and photos are not sent."],["Who processes it","Hosting, database, email and payment providers process data on our behalf. Card details go directly to the payment gateway and are never stored by us."],["Your rights","You can ask for access, correction, export or deletion of your personal data. Some billing records must be kept by law."]] },
  terms: { title: "Terms and Conditions", body: [["Your account","You are responsible for your team’s use of the workspace and for keeping sign-in details private."],["Service availability","Some modules are still in development and are labelled that way. A plan’s quota for such a module can be used only after its release."],["Your content","You own what you upload and create. You confirm you have the rights to the material you add."],["AI output","AI can be wrong. Review output before you publish it, especially prices, claims and regulated content."],["Payment","Fees are charged in advance for the period you choose, plus applicable taxes. Unpaid workspaces become read-only after a grace period."],["Ending the agreement","You can cancel at any time and keep access until the period ends."]] },
  refunds: { title: "Refund and Cancellation Policy", body: [["Cancelling","Cancel from Billing at any time. Access continues to the end of the paid period and you are not charged again."],["Duplicate or incorrect charges","If you are charged twice or the wrong amount, we refund the difference to the original payment method."],["Other refunds","Write to support with your invoice number. We reply with a decision and the reason."]] },
  cookies: { title: "Cookie Policy", body: [["Essential cookies","We use cookies to keep you signed in and to protect your session. The site does not work without them."],["Analytics","We do not currently set analytics or advertising cookies. If that changes, we will ask first."],["Landing page tests","While a company compares two versions of its landing page, a cookie remembers which version you saw for up to 30 days. It holds nothing about you and is not used anywhere else."]] },
  "acceptable-use": { title: "Acceptable Use Policy", body: [["Do not send unsolicited messages","No bulk messages, calls or emails to people who have not agreed to receive them."],["Do not mislead","No false claims, fake reviews or impersonation."],["Do not infringe","Use only material you have the right to use."],["Do not interfere","No attempts to bypass limits, access other workspaces or disrupt the service."]] },
  security: { title: "Data Security", body: [["Separation","Each company’s records are isolated by rules inside the database, checked by automated tests on every change."],["Access","Permissions are checked on the server for every action. Our staff cannot open private workspace content without a time-limited, recorded reason that your administrators can see."],["Payments","Activation happens only after the payment gateway’s signed confirmation."],["Records","Important actions are written to an activity log that cannot be edited."],["Report a concern","Contact support with the word “security” in the subject."]] },
};
