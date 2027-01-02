import type { IconName } from "@/components/icon";
/** What connects to what, and how far each one is. Nothing is called connected until it has run with a real account. */
export type State = "works" | "setup" | "planned";
export const STATES: Record<State, { label: string; tone: "good" | "neutral" }> = { works: { label: "Ready to use", tone: "good" }, setup: { label: "Built, waiting for an account", tone: "neutral" }, planned: { label: "Planned", tone: "neutral" } };
export const integrations: { name: string; icon: IconName; state: State; text: string }[] = [
  { name: "Your own systems", icon: "integrations", state: "works", text: "An automation can pass each new lead to any web address you choose, signed so you know it came from us." },
  { name: "Google lead forms", icon: "google", state: "setup", text: "Leads from a Google Ads form go straight to the right person. Connect it from your own Google Ads account." },
  { name: "Website forms", icon: "crm", state: "works", text: "Your website, Zapier or Make can add leads here, using an address and a key you make." },
  { name: "Spreadsheets", icon: "analytics", state: "works", text: "Import leads, contacts and ad results from CSV files, and download them again." },
  { name: "Email services", icon: "email", state: "setup", text: "Marketing emails can go out through any SMTP service. Bounces and complaints are read from Amazon SES." },
  { name: "Razorpay", icon: "rupee", state: "setup", text: "Takes payment for plans. Until the account is connected, checkout runs in test mode." },
  { name: "Meta Business", icon: "meta", state: "planned", text: "Ads on Facebook and Instagram. For now you plan and approve here, then run the ad in Ads Manager." },
  { name: "Facebook and Instagram posts", icon: "social", state: "setup", text: "Approved posts go out by themselves. Try it in practice today. Until Meta approves us, you get a reminder with the caption and picture ready." },
  { name: "Facebook lead forms", icon: "meta", state: "setup", text: "Leads from Facebook and Instagram forms arrive by themselves once your Page is connected." },
  { name: "Google Ads", icon: "google", state: "planned", text: "Search campaigns. For now you plan here and set the ad up in Google." },
  { name: "WhatsApp Business", icon: "whatsapp", state: "planned", text: "Real chats with customers. Practice chats work today." },
  { name: "Google Analytics", icon: "analytics", state: "planned", text: "Visitor numbers beside your leads and spend." },
  { name: "Search Console", icon: "seo", state: "planned", text: "Your real positions on Google." },
  { name: "LinkedIn", icon: "social", state: "planned", text: "Company page posts." },
  { name: "YouTube", icon: "video", state: "planned", text: "Uploading finished videos." },
  { name: "WordPress", icon: "landing", state: "planned", text: "Sending articles to your website as drafts." },
  { name: "Phone providers", icon: "calling", state: "planned", text: "Real calls to people who agreed. Practice calls work today." },
];
