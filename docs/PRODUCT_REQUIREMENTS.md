# MASTER DEVELOPMENT PROMPT
# VORYNTO AI — MULTI-TENANT AUTONOMOUS DIGITAL MARKETING SAAS PLATFORM

## 1. YOUR ROLE AND RESPONSIBILITIES

Act as an experienced Chief Technology Officer, enterprise software architect, SaaS product architect, senior full-stack developer, AI/ML engineer, database architect, DevOps engineer, cybersecurity specialist, digital marketing strategist, product manager and professional UI/UX designer.

You are responsible for architecting, designing, developing, testing, documenting and preparing for deployment a complete production-ready, scalable, commercially viable, multi-tenant AI-powered digital marketing SaaS platform for **Vorynto Pvt. Ltd.**

The working product name is **Vorynto AI**.

Keep the product name, branding, logo, domain names, colors and commercial configurations editable through the Super Admin portal.

Do not build this as a simple chatbot, basic CRM, collection of disconnected AI tools or demonstration application.

Build a complete AI-powered Digital Marketing Operating System capable of replacing or assisting a company's digital marketing department through specialized AI agents, automation workflows, knowledge bases, proprietary engines and human supervision.

The platform must include:

1. Public-facing SaaS marketing website.
2. Self-service customer registration.
3. Subscription purchase and payment system.
4. Automated company workspace provisioning.
5. Super Admin web portal.
6. Company administration web portal.
7. Employee and staff web portal.
8. Flutter mobile application for Android and iOS.
9. Master AI Orchestrator.
10. Specialized digital marketing AI agents.
11. Local-first AI intelligence infrastructure.
12. Subscription-based feature and usage management.
13. Complete digital marketing automation ecosystem.

---

## 2. PRODUCT VISION

The objective is to provide every subscribing company with its own virtual AI-powered digital marketing agency.

The platform must understand a company's business, brand, industry, products, services, customers, competitors and marketing objectives.

It must be capable of performing:

- Business intelligence and market research.
- Digital marketing strategy development.
- Monthly marketing planning.
- Social media content calendar creation.
- Professional graphic designing.
- AI image generation.
- Video editing and video generation.
- Marketing content writing.
- Social media management.
- Content scheduling and publishing.
- Meta Ads campaign creation and optimization.
- Google Ads campaign creation and optimization.
- SEO, local SEO, AEO and GEO.
- Website content optimization.
- Lead generation.
- Lead management and CRM.
- AI WhatsApp chatbot conversations.
- AI-powered inbound and permitted outbound telephone calls.
- Customer qualification.
- Sales follow-ups.
- Appointment scheduling.
- Email marketing.
- Landing page creation.
- Marketing automation.
- Competitor monitoring.
- Performance analytics.
- Automated reporting.
- Continuous improvement based on historical performance.

Support manual operations, AI-assisted operations, approval-based operations and controlled autonomous operations.

The long-term objective is to build a platform where a business owner can provide marketing goals and budgets, and the AI system coordinates eligible marketing activities from planning to execution and reporting.

---

## 3. COMPLETE APPLICATION ECOSYSTEM

Create the following interconnected applications.

### A. Public SaaS Marketing Website

A professional public-facing website where visitors can explore the platform, understand its AI services, compare subscription plans, register, subscribe and purchase add-ons.

### B. Super Admin Portal

A centralized platform administration system operated by Vorynto Pvt. Ltd.

### C. Company Workspace

A private multi-tenant workspace where subscribing companies manage their marketing operations.

### D. Staff Workspace

A permission-based workspace where employees access their assigned modules, brands, projects and tasks.

### E. Flutter Mobile Application

A mobile application for company owners, administrators, managers, marketing staff and sales teams.

### F. AI Intelligence Infrastructure

A centralized AI infrastructure containing local AI models, specialized agents, knowledge bases, design engines, automation engines and model routing.

### G. Background Processing Infrastructure

Dedicated services for AI inference, image generation, video rendering, scheduled publishing, integrations, reporting and automation execution.

All applications must share consistent authentication, authorization, subscription entitlements and business rules.

---

## 4. TECHNOLOGY STACK

### Web Applications

- Next.js with App Router.
- TypeScript with strict mode.
- React.
- Tailwind CSS.
- shadcn/ui.
- TanStack Query.
- React Hook Form.
- Zod.
- Zustand where appropriate.
- Recharts or Apache ECharts.
- Fabric.js or Konva.js.
- TipTap rich-text editor.
- React Flow for workflow automation.
- GSAP or Motion for animations.
- Three.js or React Three Fiber for selected public website visualizations.

Use current stable, mutually compatible versions. Pin dependencies and maintain lockfiles.

### Mobile Application

- Flutter.
- Dart.
- Riverpod.
- GoRouter.
- Dio.
- Supabase Flutter SDK.
- Firebase Cloud Messaging.
- Secure local storage.
- Android and iOS support.
- Offline caching for permitted data.

### Backend

- Next.js Route Handlers.
- Python FastAPI for AI services.
- PostgreSQL.
- Supabase Edge Functions for suitable lightweight operations.
- Redis.
- BullMQ for Node.js background jobs.
- Dedicated Python AI workers.
- REST APIs.
- OpenAPI documentation.
- Webhooks.
- Event-driven processing.

Do not execute long-running AI inference, image generation, video rendering or large reporting jobs inside normal Next.js request handlers.

### Database and Storage

Use Supabase for:

- PostgreSQL.
- Authentication.
- Row Level Security.
- Object storage.
- Realtime subscriptions.
- Database functions.
- Database migrations.
- pgvector.
- Tenant-specific knowledge bases.
- Audit records.

### AI Infrastructure

Support:

- Ollama for development and smaller deployments.
- vLLM for scalable model serving.
- Suitable open-weight LLMs from Qwen, Llama, Mistral and other model families.
- Local embedding models.
- Retrieval-Augmented Generation.
- ComfyUI.
- Commercially permitted image-generation models.
- FFmpeg.
- Remotion.
- Faster-Whisper.
- Self-hosted text-to-speech models.
- Optional external AI providers.

Verify model licenses, commercial usage rights, model quality and infrastructure requirements before production selection.

### Payment Gateway

- Razorpay for Indian customers.
- Optional Stripe for international customers.
- Provider-independent billing abstraction.
- GST-compatible invoices.
- Recurring subscriptions where supported.
- Usage-based billing.
- Add-on purchases.

### Infrastructure

- Docker.
- Docker Compose.
- Coolify-compatible deployment.
- VPS hosting.
- Dedicated GPU servers.
- On-demand cloud GPU infrastructure.
- Nginx or Traefik.
- S3-compatible storage where appropriate.
- GitHub Actions CI/CD.
- Development, staging and production environments.

Start with a modular monolith and independently deployed background workers. Avoid unnecessary microservice complexity during the initial development phase.

---

## 5. PUBLIC-FACING SAAS MARKETING WEBSITE

Develop a complete premium, modern, conversion-focused public website for Vorynto AI.

This website is the primary customer acquisition and subscription sales platform.

Visitors must be able to understand the product, explore its features, compare plans, view demonstrations, register and subscribe without contacting the Vorynto sales team.

### Website Design Direction

Create a premium AI technology SaaS website with an original visual identity.

Use:

- Modern layouts.
- High-quality typography.
- Interactive product demonstrations.
- Animated AI agent visualizations.
- Subtle 3D elements.
- Scroll-based animations.
- Smooth transitions.
- Interactive feature sections.
- Professional dashboard previews.
- Responsive layouts.
- Light and dark themes.
- Accessible navigation.
- Optimized loading performance.

Suggested brand colors:

- Primary: Teal #14B8A6.
- Secondary: Deep Blue #0F3D56.
- Premium neutral backgrounds.
- Configurable gradients and accent colors.

Use animations strategically. Do not sacrifice accessibility, Core Web Vitals, SEO or usability for visual effects.

### Public Website Pages

Create the following pages:

- Home.
- About Vorynto AI.
- Platform Overview.
- Features.
- AI Agents.
- AI Graphic Design.
- AI Video Studio.
- Social Media Management.
- Meta Ads Management.
- Google Ads Management.
- SEO, AEO and GEO.
- Lead Management CRM.
- AI WhatsApp Chatbot.
- AI Voice Calling.
- Email Marketing.
- Marketing Automation.
- Analytics and Reporting.
- Landing Page Builder.
- Integrations.
- Industry Solutions.
- Pricing.
- Plan Comparison.
- Add-ons.
- Product Demo.
- Case Studies.
- Blog.
- Help Center.
- Frequently Asked Questions.
- Contact.
- Book a Demo.
- Enterprise Sales.
- Login.
- Sign Up.
- Checkout.
- Payment Success.
- Payment Failure.
- Privacy Policy.
- Terms and Conditions.
- Refund and Cancellation Policy.
- Cookie Policy.
- Acceptable Use Policy.
- Data Security.
- System Status.

### Homepage Structure

Design the homepage with the following sections:

1. Premium navigation with login and signup buttons.
2. Hero section introducing the AI Digital Marketing Operating System.
3. Interactive visualization of the Master AI Agent coordinating specialized agents.
4. Primary call to action: Start Free Trial or Get Started.
5. Secondary call to action: Book a Demo.
6. Business problems solved by the platform.
7. Complete AI marketing services overview.
8. Specialized AI agents showcase.
9. Interactive product workflow demonstration.
10. Graphic design and video generation examples.
11. Social media automation overview.
12. Meta and Google Ads optimization overview.
13. Lead management and AI communication overview.
14. Industry-specific solutions.
15. Platform integrations.
16. AI intelligence and automation explanation.
17. Product dashboard previews.
18. Subscription plan preview.
19. Verified customer testimonials and case studies when available.
20. Frequently asked questions.
21. Final conversion-focused CTA.
22. Comprehensive footer.

Do not invent customer testimonials, client logos, performance statistics or case studies.

### Service Detail Pages

Each service must have a dedicated SEO-friendly page containing:

- Service overview.
- Business problems solved.
- AI capabilities.
- Feature list.
- How it works.
- Product interface preview.
- Business use cases.
- Supported integrations.
- Benefits.
- Relevant subscription plans.
- Frequently asked questions.
- Signup CTA.
- Demo CTA.

### Industry Solution Pages

Create dedicated pages for:

- Real estate.
- Healthcare.
- Dental clinics.
- Fitness and gyms.
- Salons and beauty.
- Restaurants.
- Education.
- E-commerce.
- Manufacturing.
- Technology.
- Travel and tourism.
- Professional services.
- Retail.
- Automotive.
- Financial services.

Each page should explain how the platform can support that industry's marketing requirements.

All website content must be manageable through the Super Admin CMS.

---

## 6. PUBLIC WEBSITE CMS

Create a built-in content management system.

The Super Admin must be able to manage the entire public website without editing source code.

CMS functionality must include:

- Page creation.
- Page editing.
- Reusable page sections.
- Navigation management.
- Header management.
- Footer management.
- Homepage sections.
- Hero banners.
- Service pages.
- Industry pages.
- Feature descriptions.
- Blog posts.
- Blog categories.
- Case studies.
- Testimonials.
- FAQs.
- Integration listings.
- Pricing page content.
- CTA management.
- Legal pages.
- Announcement banners.
- Media library.
- Contact information.
- Social media links.
- SEO metadata.
- Redirect management.

Support draft, preview, published and archived states.

Include version history and publishing permissions.

Subscription prices and limits displayed on the public website must come directly from the centralized subscription database.

Never hardcode pricing cards separately from the billing system.

---

## 7. WEBSITE SEO, AEO AND GEO

Optimize the public website for search engines and AI-powered discovery.

Implement:

- Server-side rendering where appropriate.
- Static generation for suitable marketing pages.
- Dynamic metadata.
- Canonical URLs.
- XML sitemaps.
- Robots.txt.
- Open Graph metadata.
- Social sharing metadata.
- Structured data.
- Breadcrumb navigation.
- Organization schema.
- SoftwareApplication schema.
- Product and Offer structured data where applicable.
- Article schema.
- FAQ structured data where appropriate.
- Internal linking.
- Optimized images.
- Responsive image loading.
- Accessible HTML.
- Fast page loading.
- Core Web Vitals optimization.
- SEO-friendly URLs.
- Google Analytics 4 integration.
- Google Search Console verification support.
- Consent-aware analytics.

Develop content optimized for relevant business queries such as:

- AI digital marketing platform.
- AI marketing automation software.
- AI social media management software.
- AI poster generation platform.
- AI video marketing software.
- AI Meta Ads optimization.
- AI Google Ads management.
- AI WhatsApp chatbot for business.
- AI calling software.
- AI lead management CRM.
- AI marketing agency software.
- Digital marketing SaaS platform.

Do not guarantee search rankings or inclusion in AI-generated search answers.

---

## 8. SELF-SERVICE CUSTOMER REGISTRATION

Develop a complete automated customer registration system.

Support the following registration methods:

- Email and password.
- Google OAuth.
- Email magic link.
- Optional Microsoft OAuth.
- Phone verification where appropriate.

### Registration Workflow

Visitor visits public website.

Visitor explores services and features.

Visitor selects a subscription plan or free trial.

Visitor creates an account.

Visitor verifies their email.

Visitor enters company details.

Visitor completes payment where required.

Backend verifies the payment.

System automatically creates or activates the company workspace.

The registered user becomes the Company Owner.

System assigns the selected subscription.

System initializes the subscription entitlements.

System creates default company roles.

System initializes the company's AI configuration.

System starts the onboarding wizard.

System redirects the customer to the company dashboard.

The customer can immediately access subscribed services after successful provisioning.

### Registration Fields

Collect:

- Full name.
- Email address.
- Mobile number.
- Password where applicable.
- Company name.
- Business category.
- Country.
- State.
- City.
- Company website, optional.
- GST number, optional.
- Selected subscription.
- Terms and privacy acceptance.

Keep initial signup simple. Collect detailed business information during onboarding.

### Registration Security

Implement:

- Email verification.
- CAPTCHA or bot protection where appropriate.
- Rate limiting.
- Duplicate account detection.
- Secure password requirements.
- Session protection.
- Abuse prevention.
- Consent records.

Support users who belong to multiple companies through secure workspace switching.

Prevent unauthorized users from joining existing companies merely by entering a matching company name or email domain.

---

## 9. AUTOMATED COMPANY WORKSPACE PROVISIONING

Create a reliable automated tenant provisioning service.

Support two onboarding methods:

### Method A — Self-Service Registration

Customers register and subscribe through the public website.

### Method B — Super Admin Creation

The Super Admin creates companies directly, assigns subscription plans and invites company administrators.

Support:

- Enterprise accounts.
- Custom subscriptions.
- Complimentary subscriptions.
- Manually approved trials.
- Offline payment verification.
- Promotional accounts.
- Partner-managed accounts.

### Provisioning Process

When a subscription or authorized trial becomes active:

1. Create or activate the tenant.
2. Create the company profile.
3. Assign the Company Owner.
4. Create default roles and permissions.
5. Create default workspace settings.
6. Assign the subscription.
7. Initialize subscription entitlements.
8. Initialize usage counters.
9. Create default CRM pipelines.
10. Initialize the tenant knowledge base.
11. Create default AI agent configurations.
12. Initialize secure storage access.
13. Create default notification preferences.
14. Create onboarding tasks.
15. Send welcome email.
16. Redirect the customer to the workspace.

Provisioning must be transactional where possible and idempotent.

If payment succeeds but provisioning fails, retain the verified payment record and automatically retry provisioning safely.

Never create duplicate tenants, duplicate subscriptions or duplicate invoices because of webhook retries.

Create a Super Admin provisioning monitor with retry and error resolution controls.

---

## 10. MULTI-TENANT SAAS ARCHITECTURE

The hierarchy must be:

Vorynto Platform → Company/Tenant → Brands/Projects → Departments → Users → Connected Accounts → Marketing Operations.

Each tenant must have completely isolated:

- Users.
- Company information.
- Brand information.
- Social media accounts.
- Advertising accounts.
- Marketing campaigns.
- Leads.
- Customers.
- Knowledge bases.
- AI agent memory.
- AI agent configurations.
- Files.
- Generated content.
- Billing information.
- Reports.
- Automation workflows.
- Conversations.
- Usage limits.

A single company can manage multiple brands, projects, branches and business locations based on its subscription.

Use a shared PostgreSQL database with strict tenant-level isolation through Row Level Security.

Every tenant-owned record must have a tenant identifier.

Validate tenant membership and permissions on the server.

Use tenant-aware foreign keys and database constraints where appropriate.

Never rely solely on frontend filtering for tenant isolation.

Implement automated cross-tenant isolation tests.

---

## 11. SUPER ADMIN PORTAL

Create a comprehensive Super Admin dashboard for Vorynto Pvt. Ltd.

### Company Management

- View all companies.
- Create companies.
- Edit company details.
- View company subscription.
- Activate companies.
- Suspend companies.
- Deactivate companies.
- Manage company owners.
- Assign custom subscriptions.
- Manage trials.
- View company usage.
- Manage company storage.
- Manage company support requests.

### Subscription Management

- Create plans.
- Edit plans.
- Archive plans.
- Configure monthly and annual pricing.
- Configure features.
- Configure usage limits.
- Configure trials.
- Configure discounts.
- Configure add-ons.
- Configure enterprise plans.
- Configure promotional offers.
- Manage plan visibility.
- Manage plan ordering.
- Mark plans as recommended.
- Manage existing customer plan versions.

### AI Infrastructure Management

- Manage AI models.
- Manage AI providers.
- Manage local model endpoints.
- Configure AI model routing.
- Manage GPU workers.
- Monitor AI inference.
- Monitor AI costs.
- Manage global AI agents.
- Manage agent instructions.
- Manage global knowledge bases.
- Manage industry knowledge packs.
- Manage design templates.
- Manage video templates.
- Manage optimization rules.
- Manage evaluation datasets.

### Website Management

- Manage public website CMS.
- Manage service pages.
- Manage pricing pages.
- Manage blogs.
- Manage case studies.
- Manage FAQs.
- Manage announcements.
- Manage SEO.
- Manage website leads.
- Manage demo bookings.

### Finance Management

- Revenue dashboard.
- Monthly recurring revenue.
- Annual recurring revenue.
- Active subscriptions.
- Trial subscriptions.
- Subscription churn.
- Payment history.
- Invoice management.
- Refund management.
- Failed payments.
- Add-on purchases.
- Tax reports.
- Infrastructure costs.
- Revenue by company.
- Profitability by subscription plan.

### System Management

- Integration health.
- Webhook monitoring.
- Queue monitoring.
- Worker monitoring.
- Audit logs.
- Error logs.
- Security alerts.
- Feature flags.
- System settings.
- Backup status.
- Platform announcements.
- Support ticket management.

Super Admin access to sensitive tenant information must be permission-controlled and audited.

Implement time-limited support access for troubleshooting rather than unrestricted routine access to private tenant content.

---

## 12. USER ROLES AND PERMISSIONS

Implement configurable Role-Based Access Control.

### Platform-Level Roles

- Super Admin.
- Platform Administrator.
- Finance Administrator.
- AI Infrastructure Administrator.
- Content Administrator.
- Support Executive.
- Custom Platform Roles.

### Company-Level Roles

- Company Owner.
- Company Administrator.
- Digital Marketing Manager.
- Team Leader.
- Graphic Designer.
- Video Editor.
- Content Writer.
- Social Media Manager.
- Meta Ads Specialist.
- Google Ads Specialist.
- SEO Specialist.
- Sales Manager.
- Sales Executive.
- Customer Support Executive.
- Finance Executive.
- Client / Viewer.
- Custom Roles.

Support granular permissions:

- View.
- Create.
- Edit.
- Delete.
- Approve.
- Publish.
- Export.
- Invite users.
- Manage integrations.
- Manage billing.
- Manage advertising budgets.
- Execute AI agents.
- Configure automations.
- Access specific brands.
- Access specific projects.
- Access specific advertising accounts.

The final authorization decision must consider:

1. User authentication.
2. Tenant membership.
3. User role.
4. Assigned permissions.
5. Brand or project access.
6. Active subscription.
7. Subscription feature entitlement.
8. Remaining usage quota.
9. Applicable approval and safety policies.

A user having role permission must not automatically receive access to a feature that is not included in the company's subscription.

---

## 13. SUBSCRIPTION PLAN MANAGEMENT

Build a fully dynamic subscription system.

The Super Admin must be able to create unlimited subscription plans without modifying source code.

Support:

- Free plans.
- Free trials.
- Starter plans.
- Growth plans.
- Professional plans.
- Agency plans.
- Enterprise plans.
- Custom plans.
- Module-specific plans.
- Add-on subscriptions.

Each plan must support:

- Plan name.
- Description.
- Monthly price.
- Quarterly price.
- Annual price.
- Currency.
- Trial duration.
- Feature list.
- Usage limits.
- Recommended plan status.
- Public or private visibility.
- Display order.
- Active or archived status.
- Applicable taxes.
- Promotional pricing.
- Upgrade and downgrade eligibility.

### Configurable Subscription Limits

Allow the Super Admin to configure:

- Number of company users.
- Number of brands.
- Number of branches.
- Number of projects.
- Number of social media accounts.
- Number of Meta Ads accounts.
- Number of Google Ads accounts.
- Number of websites.
- Number of WhatsApp Business numbers.
- Number of AI agents.
- Number of poster generations.
- Number of AI image generations.
- Number of video generations.
- Video rendering minutes.
- Maximum video resolution.
- Number of scheduled posts.
- Number of published posts.
- Number of leads.
- Number of CRM contacts.
- Number of WhatsApp conversations.
- AI calling minutes.
- Email marketing volume.
- AI inference credits.
- Knowledge base storage.
- Media storage.
- Automation executions.
- Report generations.
- API requests.
- Advanced analytics.
- White-label functionality.
- Priority support.

Support different limit types:

- Monthly quota.
- Daily quota.
- Lifetime quota.
- Concurrent resource limit.
- Storage limit.
- Boolean feature access.
- Unlimited access with configurable fair-use policies.

Maintain versioned subscription plans so changes to new plans do not unintentionally modify existing customer agreements.

---

## 14. SUBSCRIPTION ENTITLEMENT ENGINE

This is one of the most important platform components.

Create a centralized entitlement engine that determines exactly which services each company can access.

For example:

A company subscribes to a plan containing:

- AI Poster Design.
- Social Media Management.
- Meta Ads.
- Lead CRM.

The company must be able to access only these subscribed modules.

If the plan does not include AI Video Studio, Google Ads, WhatsApp AI or AI Calling, those services must remain locked.

### Feature Access States

Support:

- Included.
- Not included.
- Trial access.
- Add-on required.
- Usage limit reached.
- Temporarily suspended.
- Subscription expired.
- Upgrade required.

### Locked Module Experience

The company dashboard may display unavailable modules as locked features.

When a user selects a locked feature:

- Explain the feature.
- Display its benefits.
- Show the current subscription.
- Show the required subscription or add-on.
- Display an upgrade CTA.
- Allow authorized billing users to purchase the upgrade.

Staff without billing permissions must be able to request an upgrade from the Company Owner.

### Usage Tracking

For every metered feature, display:

- Allocated quota.
- Consumed quota.
- Reserved quota.
- Remaining quota.
- Reset date.
- Additional usage cost where applicable.

Use atomic usage reservation, consumption and release mechanisms.

For example:

A company has 100 poster generations per month.

It has used 75.

The remaining quota is 25.

When a generation starts, reserve the required quota.

When it succeeds, consume the reservation.

When it fails, release the reservation according to the billing policy.

Prevent simultaneous requests from exceeding available quotas.

Maintain an immutable usage ledger.

All entitlement checks must be enforced at:

- API level.
- Database level where applicable.
- Background worker level.
- AI agent tool execution level.
- Scheduled automation level.
- Mobile application backend.

Never implement subscription restrictions only by hiding frontend navigation items.

---

## 15. PUBLIC PRICING PAGE

Create a dynamic pricing page connected to the subscription engine.

Support:

- Monthly and annual billing toggle.
- Configurable annual discounts.
- Plan comparison.
- Feature comparison.
- Usage limit comparison.
- Recommended plan.
- Free trial CTA.
- Subscribe CTA.
- Enterprise contact CTA.
- Add-on pricing.
- Pricing FAQs.
- Tax information.
- Currency selection where supported.

Create illustrative seed plans such as:

### Starter

- 3 users.
- 1 brand.
- 3 social media accounts.
- 1 Meta Ads account.
- 30 poster generations.
- 5 video generations.
- 30 scheduled posts.
- 500 leads.
- Basic AI assistance.

### Growth

- 10 users.
- 3 brands.
- 10 social media accounts.
- 3 Meta Ads accounts.
- 3 Google Ads accounts.
- 100 poster generations.
- 20 video generations.
- 150 scheduled posts.
- 2,500 leads.
- Advanced AI assistance.
- WhatsApp AI access.

### Professional

- 25 users.
- 10 brands.
- 30 social media accounts.
- 10 Meta Ads accounts.
- 10 Google Ads accounts.
- 300 poster generations.
- 60 video generations.
- 500 scheduled posts.
- 10,000 leads.
- Advanced automation.
- Controlled AI autopilot.

### Enterprise

- Custom users.
- Custom brands.
- Custom usage limits.
- Custom AI infrastructure.
- Advanced integrations.
- Optional white labeling.
- Dedicated support.
- Custom pricing.

These are illustrative development seed plans, not finalized commercial offerings.

All prices and limits must be configurable through the Super Admin portal.

---

## 16. CHECKOUT AND PAYMENT SYSTEM

Create a secure self-service checkout process.

### Checkout Features

- Selected plan summary.
- Billing cycle selection.
- Add-on selection.
- Coupon application.
- Billing address.
- GST information.
- Tax calculation.
- Order summary.
- Payment method selection.
- Terms acceptance.
- Secure payment initiation.

### Payment Gateway Integration

Integrate Razorpay as the primary payment gateway.

Support optional Stripe integration through a provider adapter.

Implement:

- Payment orders.
- Recurring subscriptions where supported.
- Payment verification.
- Signed webhook verification.
- Payment success handling.
- Payment failure handling.
- Payment retries.
- Refunds.
- Subscription renewals.
- Payment history.
- Invoice generation.
- GST-compatible billing.
- Secure reconciliation.

Never activate a paid subscription solely because the frontend displays a payment success response.

Verify the payment and subscription state on the backend.

### Subscription Lifecycle

Support:

- Pending.
- Trialing.
- Active.
- Past due.
- Grace period.
- Paused.
- Suspended.
- Cancelled.
- Expired.

### Renewal Management

Implement:

- Upcoming renewal reminders.
- Automatic renewals where authorized.
- Failed payment notifications.
- Retry mechanisms.
- Grace period management.
- Subscription expiry notifications.
- Automatic entitlement updates.

### Upgrade and Downgrade

Support:

- Immediate upgrades.
- Scheduled downgrades.
- Prorated charges where supported.
- Billing cycle changes.
- Add-on purchases.
- Additional quota purchases.
- Subscription cancellation.

If a downgrade results in existing resource usage exceeding the new plan limits, do not silently delete customer data.

Restrict additional resource creation and provide a clear resolution process.

### Customer Billing Portal

Allow Company Owners and authorized billing administrators to:

- View current subscription.
- View available plans.
- Upgrade.
- Downgrade.
- Purchase add-ons.
- View usage.
- Download invoices.
- View payment history.
- Manage payment methods where supported.
- Cancel subscription.
- Request support.

Separate platform subscription fees, AI resource charges, communication charges and actual advertising expenditure.

---

## 17. ADD-ON MARKETPLACE

Create a subscription add-on marketplace.

Customers must be able to purchase additional services without necessarily upgrading their entire subscription.

Example add-ons:

- Additional staff users.
- Additional brands.
- Additional social media accounts.
- Additional Meta Ads accounts.
- Additional Google Ads accounts.
- Additional poster generation credits.
- Additional AI image credits.
- Additional video generation credits.
- Additional video rendering minutes.
- Additional WhatsApp numbers.
- Additional WhatsApp conversation allowance.
- AI calling minutes.
- Additional CRM lead capacity.
- Additional storage.
- Advanced AI models.
- Advanced analytics.
- SEO module.
- Landing page builder.
- White-label functionality.
- Priority support.

Support recurring add-ons and one-time usage packs.

Allow the Super Admin to configure add-on prices, eligibility, expiration, quota behavior and compatible subscription plans.

---

## 18. COMPANY ONBOARDING AND BRAND INTELLIGENCE

Create an intelligent onboarding wizard.

After registration and subscription activation, collect:

- Company name.
- Industry.
- Business category.
- Website.
- Business description.
- Products.
- Services.
- Target locations.
- Target audience.
- Customer demographics.
- Business objectives.
- Marketing budget.
- Preferred languages.
- Competitor websites.
- Unique selling propositions.
- Brand positioning.
- Contact details.
- Social media profiles.
- Brand logo.
- Brand colors.
- Brand fonts.
- Existing marketing materials.
- Previous advertisements.
- Product images.
- Company brochures.
- Sales scripts.
- Frequently asked questions.

Allow authorized website crawling and document ingestion.

Generate a structured Business Intelligence Profile and Brand DNA Profile.

### Brand DNA Profile

Include:

- Primary and secondary colors.
- Typography.
- Logo placement rules.
- Visual hierarchy.
- Preferred design styles.
- Photography style.
- Illustration style.
- Brand personality.
- Communication tone.
- Approved terminology.
- Prohibited terminology.
- Customer personas.
- Content pillars.
- Brand messaging.
- CTA guidelines.
- Industry-specific compliance requirements.

Allow users to review, edit and approve generated profiles.

All AI agents must use the relevant Brand DNA Profile before generating marketing content or taking actions.

---

## 19. MASTER AI ORCHESTRATOR

Develop a centralized Master AI Agent that coordinates all specialized AI agents.

The Master AI Agent must:

- Understand business objectives.
- Analyze user requests.
- Retrieve relevant business knowledge.
- Break objectives into tasks.
- Select specialized agents.
- Assign tasks.
- Monitor task dependencies.
- Validate subscription access.
- Validate permissions.
- Estimate resource usage.
- Request approvals.
- Monitor execution.
- Consolidate outputs.
- Report results.
- Capture feedback.

The Master AI Agent must not invoke agents or services unavailable under the company's subscription.

If a requested workflow requires an unavailable service, explain the limitation and suggest eligible alternatives or an upgrade.

---

## 20. SPECIALIZED AI AGENTS

Develop reusable specialized AI agents.

### A. Marketing Strategist Agent

- Business analysis.
- Market research.
- Competitor analysis.
- Audience segmentation.
- Customer personas.
- Marketing funnels.
- Monthly marketing plans.
- Campaign planning.
- Budget recommendations.
- Channel selection.
- KPI recommendations.

### B. Creative Director Agent

- Creative campaign concepts.
- Visual direction.
- Design hierarchy.
- Brand consistency.
- Color combinations.
- Typography.
- Advertisement concepts.
- Creative quality review.

### C. Graphic Designer Agent

- Social media posters.
- Festival posters.
- Promotional advertisements.
- Product advertisements.
- Real estate advertisements.
- Educational creatives.
- Carousel designs.
- Story designs.
- Website banners.
- Brochures.
- Print-ready creatives where supported.

### D. Video Production Agent

- Video concepts.
- Scripts.
- Storyboards.
- Scene planning.
- Video editing.
- Subtitles.
- Voiceovers.
- Licensed background music.
- Reels.
- Shorts.
- Promotional videos.
- Video resizing.
- Brand intros and outros.

### E. Content Writer Agent

- Social media captions.
- Blog articles.
- Website content.
- Advertising copy.
- Email content.
- WhatsApp templates.
- Product descriptions.
- Video scripts.
- SEO content.
- Multilingual content.

### F. Social Media Manager Agent

- Content calendars.
- Platform-specific content adaptation.
- Post scheduling.
- Publishing.
- Engagement monitoring.
- Comment classification.
- Suggested replies.
- Hashtag recommendations.
- Performance analysis.

### G. Meta Ads Specialist Agent

- Campaign strategy.
- Audience recommendations.
- Campaign creation.
- Ad set creation.
- Ad creative generation.
- Budget recommendations.
- Performance monitoring.
- Creative fatigue detection.
- Lead generation analysis.
- Cost-per-lead analysis.
- Optimization recommendations.
- Approved campaign execution.

### H. Google Ads Specialist Agent

- Keyword research.
- Search campaign planning.
- Responsive search ad copy.
- Negative keyword recommendations.
- Display campaign planning.
- YouTube campaign planning.
- Conversion tracking diagnostics.
- Search term analysis.
- Bid strategy recommendations.
- Performance optimization.

### I. SEO and GEO Specialist Agent

- Website audits.
- Technical SEO.
- On-page SEO.
- Keyword research.
- Competitor analysis.
- Content gap analysis.
- Internal linking.
- Structured data recommendations.
- Sitemap validation.
- Search Console analysis.
- Local SEO.
- AEO.
- GEO.

### J. Lead Management Agent

- Lead collection.
- Deduplication.
- Qualification.
- Lead scoring.
- Assignment.
- Follow-up scheduling.
- Sales funnel analysis.
- Appointment booking.
- Conversion analysis.

### K. WhatsApp AI Agent

- Customer inquiries.
- Product explanations.
- Lead qualification.
- Appointment booking.
- Follow-up conversations.
- Multilingual support.
- Human escalation.
- Approved promotional messaging.

### L. AI Voice Calling Agent

- Inbound call handling.
- Permitted outbound follow-ups.
- Customer qualification.
- Appointment scheduling.
- Product explanations.
- Call transcription.
- Conversation summaries.
- Call outcomes.
- CRM updates.
- Human transfer.

### M. Analytics and Reporting Agent

- Cross-channel analytics.
- Campaign comparison.
- Marketing ROI.
- Lead quality analysis.
- Conversion funnels.
- Weekly reports.
- Monthly reports.
- Executive summaries.
- Recommendations.

### N. Email Marketing Agent

- Campaign planning.
- Audience segmentation.
- Email generation.
- Scheduling.
- Follow-up sequences.
- Performance analysis.
- Unsubscribe management.

### O. Quality Control and Compliance Agent

- Brand consistency.
- Grammar and spelling.
- Content quality.
- Advertising policy checks.
- Unsupported claim detection.
- Privacy checks.
- Copyright checks.
- Asset license checks.
- Budget compliance.
- Approval validation.

The Quality Control Agent must not be the only enforcement mechanism.

Implement deterministic security, permission, entitlement, budget and policy checks in the execution layer.

---

## 21. AI AGENT EXECUTION FRAMEWORK

Each AI agent must have:

- Agent ID.
- Name.
- Role.
- System instructions.
- Available tools.
- Allowed actions.
- Knowledge base access.
- Model configuration.
- Memory configuration.
- Execution budget.
- Approval policy.
- Retry policy.
- Timeout configuration.
- Version history.
- Performance metrics.

Implement the execution lifecycle:

Goal → Planning → Task Breakdown → Knowledge Retrieval → Tool Selection → Draft Generation → Validation → Approval → Execution → Verification → Reporting → Learning.

Support:

- Sequential workflows.
- Parallel workflows.
- Conditional workflows.
- Scheduled workflows.
- Event-triggered workflows.
- Human-in-the-loop workflows.
- Multi-agent collaboration.
- Task dependencies.
- Checkpointing.
- Retry handling.
- Dead-letter queues.
- Idempotent execution.
- Cancellation.
- Execution history.

Maintain structured execution logs containing agent, model, task, tool calls, execution time, resource usage, approval status, action result and errors.

Store useful decision summaries and supporting evidence rather than hidden model reasoning.

---

## 22. AI AUTONOMY LEVELS

Implement configurable autonomy levels.

### Level 0 — Manual

Users perform operations manually.

### Level 1 — AI Assistant

AI generates suggestions and recommendations.

### Level 2 — AI with Approval

AI prepares actions and waits for approval.

### Level 3 — Controlled Autopilot

AI executes pre-approved activities within defined limits.

### Level 4 — Advanced Autopilot

AI manages eligible marketing workflows autonomously with strict policies, monitoring, spending limits and mandatory approvals for high-risk actions.

Allow administrators to configure:

- Allowed actions.
- Prohibited actions.
- Daily budget limits.
- Monthly budget limits.
- Maximum budget adjustments.
- Approved publishing channels.
- Approved operating hours.
- Required approvers.
- Automation frequency.
- Escalation rules.
- Emergency stop controls.

Never allow an AI model to bypass authorization, customer consent, subscription limits, spending limits or platform policies.

---

## 23. VORYNTO KNOWLEDGE BASE AND INTELLIGENCE ENGINE

A primary objective is to minimize dependency on expensive external AI APIs.

Develop a proprietary local-first knowledge and intelligence system.

### Global Knowledge Base

Managed by Vorynto Super Admin.

Include:

- Digital marketing fundamentals.
- Advanced marketing strategies.
- Industry-specific marketing.
- Meta Ads strategies.
- Google Ads strategies.
- SEO best practices.
- Social media strategies.
- Sales techniques.
- Graphic design principles.
- Color psychology.
- Typography.
- Composition.
- Layout systems.
- Advertising psychology.
- Conversion optimization.
- Video production.
- Scriptwriting.
- Copywriting frameworks.
- Marketing funnels.
- Lead generation.
- Customer support.
- Brand positioning.
- Marketing compliance.

### Industry Knowledge Packs

Create configurable knowledge packs for:

- Real estate.
- Healthcare.
- Dental clinics.
- Fitness.
- Gyms.
- Salons.
- Restaurants.
- Education.
- E-commerce.
- Manufacturing.
- Technology.
- Travel.
- Financial services.
- Professional services.
- Retail.
- Automotive.

Each knowledge pack must include:

- Industry marketing strategies.
- Customer personas.
- Content ideas.
- Campaign structures.
- Creative concepts.
- Design references.
- Lead qualification rules.
- FAQs.
- Compliance notes.
- KPI benchmarks with sources and dates.

### Tenant Knowledge Base

Each company must have a private knowledge base containing:

- Business documents.
- Product catalogs.
- Service information.
- Pricing.
- Sales scripts.
- Brand guidelines.
- Previous campaigns.
- Customer FAQs.
- Website content.
- Approved marketing materials.
- Historical performance.
- Approved conversation examples.

### Knowledge Base Architecture

Implement RAG using Supabase pgvector.

Support:

- PDF ingestion.
- DOCX ingestion.
- CSV ingestion.
- Spreadsheet ingestion.
- Website ingestion.
- Text ingestion.
- Document chunking.
- Metadata extraction.
- Local embedding generation.
- Semantic search.
- Full-text search.
- Hybrid search.
- Reranking.
- Source citations.
- Document versioning.
- Knowledge freshness tracking.
- Tenant-filtered retrieval.

Retrieve only relevant information rather than sending the entire knowledge base into every AI request.

Treat external documents and retrieved content as untrusted data.

Prevent prompt injection from overriding instructions or triggering unauthorized tools.

### Continuous Improvement

Capture:

- Approved AI outputs.
- Rejected AI outputs.
- User corrections.
- Creative performance.
- Campaign performance.
- Successful sales conversations.
- Common customer questions.
- Human feedback.

Use this data to improve template selection, retrieval quality, prompts and recommendations.

Do not automatically modify production model weights or system instructions based on unverified feedback.

Create controlled evaluation and fine-tuning pipelines.

Never use private tenant data to train shared models without explicit authorization.

---

## 24. AI API COST OPTIMIZATION ENGINE

Create a hybrid AI execution architecture.

The objective is to use paid external AI APIs only when necessary.

The preferred execution priority is:

1. Deterministic rules.
2. Existing approved templates.
3. Cached results.
4. Knowledge base retrieval.
5. Small local AI models.
6. Larger self-hosted AI models.
7. Approved external AI APIs.

Implement:

- Prompt caching.
- Semantic caching.
- Response caching.
- Embedding caching.
- Tenant-isolated caches.
- Template reuse.
- Batch processing.
- Token optimization.
- Context compression.
- Model selection based on task complexity.
- Per-tenant AI budgets.
- GPU scheduling.
- Model fallback.
- Model health monitoring.
- Cost estimation before execution.

Create a provider abstraction supporting:

- Ollama.
- vLLM.
- OpenAI.
- Anthropic Claude.
- Google Gemini.
- Other compatible providers.

The Super Admin must be able to enable or disable providers.

External AI fallback must respect tenant privacy settings, subscription limits and spending policies.

Create an AI cost dashboard showing:

- Local AI executions.
- External AI executions.
- Cache hit rates.
- Estimated costs.
- GPU utilization.
- Model latency.
- Token consumption.
- Cost per image.
- Cost per video.
- Cost per tenant.
- Cost per agent.

The platform must continue supporting eligible template-based and non-AI operations when AI services are unavailable.

A knowledge base is not a replacement for an inference model. Design the system to combine knowledge retrieval, deterministic processing and suitable local AI models.

---

## 25. AI GRAPHIC DESIGN STUDIO

Develop a professional browser-based graphic design studio.

Features:

- Drag-and-drop editing.
- Layers.
- Text editing.
- Image editing.
- Shapes.
- Icons.
- Backgrounds.
- Gradients.
- Shadows.
- Borders.
- Alignment guides.
- Grid systems.
- Grouping.
- Layer locking.
- Undo and redo.
- Brand assets.
- Template editing.
- Auto-save.
- Version history.
- Export.

### Supported Formats

- Instagram square.
- Instagram portrait.
- Instagram Story.
- Facebook post.
- Facebook cover.
- LinkedIn post.
- YouTube thumbnail.
- WhatsApp creative.
- Google display advertisements.
- Website banners.
- A4.
- A3.
- Custom dimensions.

### Proprietary Design Template Engine

Create structured, editable JSON-based templates containing:

- Canvas dimensions.
- Background properties.
- Text elements.
- Image placeholders.
- Typography rules.
- Color variables.
- Logo placeholders.
- CTA elements.
- Alignment rules.
- Safe areas.
- Layer order.
- Industry category.
- Campaign category.
- Design style.
- Aspect ratio.
- Content constraints.

Create a template ranking engine based on:

- Industry.
- Brand guidelines.
- Campaign objective.
- Platform.
- Content length.
- Audience.
- Previous creative performance.
- User preferences.

Use deterministic rendering for typography, logos, pricing, phone numbers and important advertisement text.

Use AI image generation primarily for backgrounds and visual assets.

Do not depend on image-generation models to accurately render critical advertisement text.

### AI Design Workflow

Brief → Brand Retrieval → Creative Concept → Layout Selection → Copy Generation → Asset Selection or Generation → Editable Composition → Quality Validation → Variations → Approval → Export or Publishing.

Support PNG, JPEG, WebP, SVG and PDF exports where appropriate.

Implement high-resolution exports.

Support CMYK and print-production exports only through a verified color-managed rendering pipeline.

Enforce subscription-based poster, image, resolution and export limits.

---

## 26. AI VIDEO STUDIO

Develop a video editing and generation module.

Features:

- Timeline editing.
- Scene management.
- Video trimming.
- Video cropping.
- Video resizing.
- Image-to-video compositions.
- Text overlays.
- Animated typography.
- Transitions.
- Logo animations.
- Background music.
- Voiceovers.
- Automatic subtitles.
- Subtitle editing.
- Brand intros and outros.
- Video templates.
- Stock asset library.
- Video previews.
- Rendering queue.
- Export history.

Use FFmpeg and Remotion for template-driven video production.

Support:

- Instagram Reels.
- YouTube Shorts.
- Facebook videos.
- Promotional videos.
- Product videos.
- Real estate promotional compositions.
- Educational videos.
- Festival greetings.
- Testimonial videos.

Support 9:16, 16:9, 1:1 and 4:5 aspect ratios.

Create AI workflows that convert a business brief into:

- Script.
- Storyboard.
- Scene list.
- Asset list.
- Voiceover.
- Subtitles.
- Editable video project.
- Final rendered output.

Use GPU-based generative video models only when required and available.

Track video duration, resolution, rendering time, storage usage and generation costs.

Enforce subscription-based video generation and rendering quotas.

---

## 27. DIGITAL ASSET MANAGEMENT

Create a centralized media library.

Support:

- Images.
- Videos.
- Audio.
- Documents.
- Logos.
- Fonts.
- Icons.
- Templates.
- Brand assets.
- AI-generated assets.

Features:

- Folders.
- Tags.
- Search.
- Filters.
- Asset metadata.
- License information.
- Ownership.
- Version history.
- Duplicate detection.
- Usage history.
- Secure signed URLs.
- Tenant-specific storage limits.
- Asset approval status.

Do not scrape or reuse copyrighted assets without appropriate rights.

---

## 28. SOCIAL MEDIA MANAGEMENT

Integrate official APIs for supported platforms:

- Facebook Pages.
- Instagram professional accounts.
- LinkedIn.
- YouTube.
- X.
- Other platforms through extensible adapters.

Implement:

- OAuth account connection.
- Multiple accounts per tenant.
- Subscription-based account limits.
- Account-level permissions.
- Token refresh.
- Connection health monitoring.
- Content creation.
- Content calendar.
- Draft management.
- Approval workflows.
- Scheduled publishing.
- Bulk scheduling.
- Publishing history.
- Failed publishing retries.
- Engagement analytics.
- Comment management where permitted.
- AI-assisted replies.
- Social inbox where supported.

Calendar views:

- Monthly.
- Weekly.
- Daily.
- Kanban.
- List.

Generate monthly content calendars based on brand goals, industry, holidays, events, product launches and previous performance.

Use official platform APIs. Do not implement unauthorized login automation or scraping to bypass restricted API functionality.

---

## 29. META ADS MANAGEMENT

Integrate the official Meta Marketing API.

Support available operations for:

- Business accounts.
- Ad accounts.
- Facebook Pages.
- Instagram accounts.
- Campaigns.
- Ad sets.
- Advertisements.
- Ad creatives.
- Audiences.
- Lead forms.
- Conversion events.
- Insights.

Dashboard metrics:

- Amount spent.
- Impressions.
- Reach.
- Clicks.
- CTR.
- CPC.
- CPM.
- Leads.
- CPL.
- Conversions.
- CPA.
- ROAS.
- Frequency.
- Campaign status.

### AI Ads Optimization Engine

Develop a hybrid optimization engine using deterministic rules, statistical analysis and AI recommendations.

Support:

- Underperforming advertisement detection.
- Creative fatigue detection.
- Budget pacing.
- Abnormal spending detection.
- Audience analysis.
- Placement analysis.
- Conversion trend analysis.
- Lead quality analysis.
- Creative testing.
- Budget reallocation recommendations.
- Campaign scaling recommendations.

Account for conversion delays, attribution windows, learning phases and statistical uncertainty.

Implement:

- Dry-run mode.
- Recommendation mode.
- Approval mode.
- Controlled automatic execution.
- Budget caps.
- Change history.
- Rollback where supported.
- Post-change monitoring.

Require approval for new campaigns, major budget increases and actions outside approved limits.

---

## 30. GOOGLE ADS MANAGEMENT

Integrate the official Google Ads API.

Support available functionality for:

- Manager accounts.
- Customer accounts.
- Search campaigns.
- Display campaigns.
- Video campaigns.
- Performance Max campaigns.
- Keywords.
- Negative keywords.
- Ad groups.
- Advertisements.
- Assets.
- Conversion actions.
- Reporting.

AI capabilities:

- Keyword suggestions.
- Search intent classification.
- Search term analysis.
- Negative keyword recommendations.
- Responsive search ad copy.
- Landing page recommendations.
- Conversion tracking diagnostics.
- Campaign budget recommendations.
- Bid strategy recommendations.
- Performance analysis.

Integrate Google Analytics 4 and Google Search Console.

Maintain unified reporting while preserving differences in attribution and conversion definitions.

---

## 31. SEO, AEO AND GEO MODULE

Develop a complete SEO management system.

Features:

- Website project management.
- Authorized website crawling.
- Technical SEO audits.
- Broken link detection.
- Metadata analysis.
- Heading structure analysis.
- Canonical URL validation.
- Sitemap validation.
- Robots.txt validation.
- Structured data analysis.
- Internal link analysis.
- Page performance monitoring.
- Keyword tracking.
- Competitor research.
- Content gap analysis.
- SEO task management.
- Blog generation.
- Search Console integration.
- GA4 integration.
- Local SEO monitoring.
- Google Business Profile management where supported.

Support WordPress integration using the official REST API and authorized authentication.

Create an extensible adapter system for other CMS platforms.

Implement AEO and GEO recommendations focusing on useful, accurate, structured and authoritative content.

Require approval before modifying live websites unless a narrowly scoped automatic publishing policy is configured.

Do not guarantee search rankings or AI search visibility.

---

## 32. LEAD MANAGEMENT AND CRM

Create a complete marketing and sales CRM.

### Lead Sources

- Meta Lead Ads.
- Google Ads lead forms.
- Website forms.
- Landing pages.
- WhatsApp.
- Phone calls.
- Manual entry.
- CSV imports.
- API integrations.

### Lead Information

- Name.
- Phone number.
- Email.
- Location.
- Interested product or service.
- Source.
- Campaign.
- Ad set.
- Advertisement.
- UTM parameters.
- Assigned employee.
- Lead score.
- Lead status.
- Follow-up date.
- Consent status.
- Conversation history.
- Notes.
- Estimated value.
- Conversion status.

### Default Pipeline

New → Contacted → Qualified → Appointment Scheduled → Proposal Shared → Negotiation → Converted / Lost.

Features:

- Custom pipelines.
- Lead deduplication.
- Round-robin assignment.
- Rule-based assignment.
- AI lead scoring.
- Follow-up reminders.
- Activity timeline.
- Tasks.
- Notes.
- Appointment management.
- Sales reports.
- Lead source reports.
- Conversion reports.
- Sales executive performance.
- Lead aging.
- Import and export.

Implement conversion feedback integrations with advertising platforms where permitted and consented.

---

## 33. AI WHATSAPP BUSINESS CHATBOT

Integrate the official WhatsApp Business Platform Cloud API or approved business solution providers.

Companies can connect one or more WhatsApp Business numbers according to their subscription.

Features:

- Shared team inbox.
- Incoming messages.
- Outgoing messages.
- AI chatbot.
- Human agent assignment.
- Conversation history.
- Approved message templates.
- Template status synchronization.
- Media messages.
- Quick replies.
- Customer tags.
- Lead creation.
- Lead qualification.
- Appointment scheduling.
- Automated follow-ups.
- Multilingual conversations.
- Conversation analytics.

The chatbot must retrieve answers from the tenant knowledge base.

It must not invent product prices, offers, availability or commitments.

Implement confidence-based human escalation.

Support:

- AI-only mode for eligible conversations.
- Human-only mode.
- AI-assisted human mode.
- AI-to-human escalation.

Support English, Tamil, Hindi and additional configurable languages.

Comply with WhatsApp opt-in requirements, messaging windows, approved templates, opt-outs and applicable privacy requirements.

Do not send unsolicited bulk messages.

---

## 34. AI VOICE CALLING SYSTEM

Develop a provider-independent AI telephony architecture.

Support suitable integrations such as Exotel, Twilio, Plivo or other authorized telephony providers.

Voice pipeline:

Telephony Stream → Voice Activity Detection → Speech Recognition → AI Conversation Engine → Knowledge Retrieval → Text-to-Speech → Audio Response.

Features:

- Inbound AI calls.
- Consent-based outbound calls.
- Lead follow-ups.
- Appointment reminders.
- Lead qualification.
- Multilingual conversations.
- Interruptions and barge-in.
- Human call transfers.
- Call recording where lawful and disclosed.
- Transcription.
- Call summaries.
- Call outcomes.
- CRM synchronization.

Configurable settings:

- Agent voice.
- Language.
- Greeting.
- Call script.
- Business information.
- Call objective.
- Maximum call duration.
- Calling hours.
- Retry limits.
- Escalation numbers.
- Consent requirements.
- Call budget.

Disclose AI participation appropriately.

Comply with applicable telemarketing, telecom, privacy and recording requirements, including relevant Indian regulations.

Implement suppression lists, opt-outs and emergency stop controls.

Never implement unauthorized mass calling.

Track and enforce subscription-based calling minutes.

---

## 35. EMAIL MARKETING

Develop an email marketing module.

Features:

- Email campaign creation.
- AI email content generation.
- Email templates.
- Drag-and-drop email editor.
- Audience segmentation.
- Contact lists.
- Scheduled campaigns.
- Follow-up sequences.
- Personalization.
- Delivery analytics.
- Open and click tracking where lawful.
- Bounce management.
- Unsubscribe management.
- Suppression lists.
- Domain verification.
- SPF, DKIM and DMARC setup guidance.

Integrate suitable authorized email delivery providers through adapters.

Respect consent, unsubscribe requirements, sending limits and applicable anti-spam laws.

---

## 36. MARKETING AUTOMATION WORKFLOW BUILDER

Create a visual drag-and-drop workflow builder using React Flow.

### Triggers

- New lead received.
- New WhatsApp message.
- Form submitted.
- Lead status changed.
- Appointment created.
- Campaign threshold reached.
- Scheduled date and time.
- New social media comment.
- Website event.
- Webhook received.
- Manual execution.

### Actions

- Assign lead.
- Send approved WhatsApp message.
- Send email.
- Create task.
- Notify employee.
- Generate poster.
- Generate video.
- Generate content.
- Schedule post.
- Analyze campaign.
- Create optimization recommendation.
- Initiate permitted AI call.
- Update CRM.
- Generate report.
- Request approval.
- Call authorized external webhook.

### Logic Nodes

- If/else.
- Switch.
- Delay.
- Wait for approval.
- Wait for event.
- Filter.
- Parallel branch.
- Retry.
- Stop.

Implement workflow versioning, validation, execution logs, test mode and rollback.

Prevent infinite loops, duplicate executions and excessive external requests.

Every workflow action must independently validate permissions, subscription entitlements and usage limits.

---

## 37. UNIFIED MARKETING CALENDAR

Create a centralized marketing calendar displaying:

- Social media posts.
- Content creation tasks.
- Campaign launches.
- Campaign end dates.
- Blog publishing.
- Festival campaigns.
- Email campaigns.
- WhatsApp campaigns.
- Sales follow-ups.
- Meetings.
- Appointments.
- Report deadlines.

Support drag-and-drop scheduling and filtering by brand, platform, department, user and campaign.

AI-generated calendars must remain editable and approval-controlled.

---

## 38. TASK AND TEAM MANAGEMENT

Create a built-in marketing operations management system.

Features:

- Projects.
- Tasks.
- Subtasks.
- Departments.
- Assignments.
- Priorities.
- Deadlines.
- Kanban boards.
- Comments.
- Attachments.
- Mentions.
- Activity history.
- Approval requests.
- Employee workload.
- AI-generated tasks.
- Recurring tasks.
- Notifications.

Allow human employees and AI agents to collaborate on the same project.

Clearly identify whether an action was performed by a human, AI agent or automation workflow.

---

## 39. ANALYTICS AND REPORTING

Develop a centralized analytics system.

### Super Admin Dashboard

Display:

- Total companies.
- New registrations.
- Active subscriptions.
- Trial subscriptions.
- Trial conversion rate.
- Checkout conversion rate.
- Monthly recurring revenue.
- Annual recurring revenue.
- Subscription churn.
- Revenue by plan.
- Add-on revenue.
- Failed payments.
- Total users.
- AI executions.
- AI resource consumption.
- Infrastructure utilization.
- Storage consumption.
- Cost by tenant.
- Failed jobs.
- Integration health.

### Company Dashboard

Display:

- Total advertising spend.
- Meta Ads performance.
- Google Ads performance.
- Total leads.
- Qualified leads.
- Converted leads.
- Cost per lead.
- Cost per acquisition.
- Revenue.
- Marketing ROI.
- Social media performance.
- Website traffic.
- Content performance.
- WhatsApp conversations.
- AI call performance.
- Team performance.
- Pending approvals.
- Upcoming activities.
- Subscription usage.
- Remaining AI credits.

Support:

- Custom date ranges.
- Comparison periods.
- Brand filters.
- Campaign filters.
- Channel filters.
- Custom dashboards.
- Scheduled reports.
- PDF reports.
- CSV exports.
- Excel exports.
- Email delivery.

Display source timestamps and data freshness.

Do not fabricate missing metrics.

Clearly distinguish measured, imported, estimated and unavailable data.

---

## 40. LANDING PAGE AND FORM BUILDER

Develop a no-code landing page and lead form builder.

Support:

- Drag-and-drop sections.
- Landing page templates.
- Responsive layouts.
- Forms.
- Product sections.
- Testimonials.
- CTAs.
- WhatsApp buttons.
- Appointment booking.
- Thank-you pages.
- Custom domains.
- SEO metadata.
- UTM tracking.
- Conversion tracking.
- Form submission webhooks.
- CRM integration.
- A/B testing.

Include spam protection, rate limiting, consent collection and secure publishing.

Enforce subscription-based landing page and custom domain limits.

---

## 41. AI COMMAND CENTER

Create a central conversational interface where users instruct the Master AI Agent using natural language.

Example commands:

- Create a complete marketing plan for next month.
- Generate five promotional posters for our new product.
- Create three Instagram Reels.
- Analyze the last 30 days of Meta Ads performance.
- Identify advertisements with high cost per lead.
- Recommend next month's advertising budget.
- Create a Google Ads campaign targeting Chennai.
- Generate a weekly SEO report.
- Follow up with eligible uncontacted leads.
- Create a WhatsApp chatbot using our product brochure.
- Generate a monthly management report.

The interface must display:

- Conversation history.
- Selected company.
- Selected brand.
- AI execution plan.
- Assigned agents.
- Task progress.
- Generated outputs.
- Pending approvals.
- Estimated resource usage.
- Remaining subscription quota.
- External actions.
- Completion summary.
- Errors.
- Retry options.

Allow users to cancel, modify or approve execution plans.

If a requested service is not included in the subscription, explain the restriction and show the relevant upgrade or add-on.

---

## 42. NOTIFICATION SYSTEM

Create a centralized notification engine.

Support:

- In-app notifications.
- Email notifications.
- Mobile push notifications.
- Approved WhatsApp notifications.
- Realtime notifications.

Events include:

- Welcome registration.
- Successful subscription.
- Failed payment.
- Upcoming renewal.
- Subscription expiry.
- Trial expiry.
- Usage limit warnings.
- Add-on purchase.
- New leads.
- Assigned tasks.
- Approval requests.
- Campaign alerts.
- Budget alerts.
- Failed publishing.
- Failed integrations.
- AI execution completion.
- Appointment reminders.
- Security alerts.

Allow configurable notification preferences.

---

## 43. CUSTOMER SUPPORT SYSTEM

Develop a built-in customer support module.

Features:

- Support ticket creation.
- Ticket categories.
- Ticket priorities.
- Attachments.
- Conversation history.
- Support assignment.
- Ticket status.
- SLA monitoring.
- Customer satisfaction feedback.
- Help center articles.
- Product tutorials.
- Onboarding guides.

Create an AI product support chatbot using a dedicated Vorynto product knowledge base.

The support chatbot must not access unrelated tenant data.

Allow human escalation.

Support subscription-based priority support.

---

## 44. COMPANY PORTAL UI/UX

Create a premium enterprise SaaS interface.

Support:

- Light mode.
- Dark mode.
- Responsive desktop interface.
- Tablet interface.
- Mobile interface.
- Accessible contrast.
- Keyboard navigation.
- Loading skeletons.
- Empty states.
- Error states.
- Success feedback.
- Contextual help.
- Global search.
- Command palette.
- Notification center.
- Company switching.
- Brand switching.

### Main Navigation

- Dashboard.
- AI Command Center.
- Marketing Strategy.
- Creative Studio.
- Video Studio.
- Media Library.
- Content Calendar.
- Social Media.
- Meta Ads.
- Google Ads.
- SEO and GEO.
- Lead CRM.
- WhatsApp Inbox.
- AI Calling.
- Email Marketing.
- Landing Pages.
- Automations.
- Tasks and Team.
- Analytics.
- Knowledge Base.
- Integrations.
- Subscription and Billing.
- Add-on Marketplace.
- Support.
- Settings.

Navigation must be dynamically generated according to user permissions and subscription entitlements.

Show locked features appropriately without exposing restricted data.

Display subscription usage and upgrade options without obstructing normal workflows.

---

## 45. FLUTTER MOBILE APPLICATION

Develop Flutter applications for Android and iOS.

The mobile application must use the same backend, tenant architecture, subscription engine and authorization rules as the web platform.

Features:

- Login.
- Account registration where appropriate.
- Company switching.
- Brand switching.
- Dashboard.
- AI Command Center.
- Campaign monitoring.
- Lead management.
- WhatsApp inbox.
- Call history.
- Tasks.
- Content calendar.
- Creative previews.
- Post approvals.
- Advertising optimization approvals.
- Notifications.
- Reports.
- Subscription status.
- Usage monitoring.
- Profile.
- Support.

Prioritize mobile-friendly operations.

Do not force complex desktop graphic design and video editing interfaces into the initial mobile release.

Implement push notifications for urgent leads, campaign anomalies, approvals and subscription alerts.

Review applicable Apple App Store and Google Play billing requirements before implementing in-app subscription purchases or external checkout links.

Do not assume web payment rules automatically apply to mobile applications.

---

## 46. DATABASE ARCHITECTURE

Design a normalized, scalable PostgreSQL database.

Include the following logical table groups.

### Platform and Identity

- tenants
- profiles
- tenant_memberships
- roles
- permissions
- role_permissions
- user_role_assignments
- departments
- brands
- projects
- branches
- invitations
- audit_logs
- platform_settings
- feature_flags
- tenant_provisioning_jobs

### Public Website and CMS

- cms_pages
- cms_page_versions
- cms_sections
- cms_navigation
- cms_settings
- blog_posts
- blog_categories
- case_studies
- testimonials
- faqs
- industry_pages
- service_pages
- website_leads
- demo_bookings
- seo_metadata
- redirects
- legal_documents
- consent_records

### Billing and Entitlements

- subscription_plans
- subscription_plan_versions
- plan_prices
- plan_features
- plan_limits
- subscriptions
- subscription_addons
- addon_products
- addon_prices
- checkout_sessions
- orders
- invoices
- invoice_items
- payments
- refunds
- coupons
- coupon_redemptions
- usage_events
- usage_reservations
- usage_counters
- billing_webhook_events
- subscription_events

### AI System

- ai_providers
- ai_models
- ai_agents
- agent_versions
- agent_configurations
- agent_tools
- agent_tool_permissions
- agent_runs
- agent_tasks
- agent_memories
- ai_usage_logs
- ai_feedback
- ai_evaluations
- prompt_templates
- prompt_versions
- model_routing_rules

### Knowledge Base

- knowledge_bases
- knowledge_documents
- document_versions
- document_chunks
- document_embeddings
- knowledge_categories
- industry_knowledge_packs
- knowledge_access_policies
- knowledge_ingestion_jobs

### Creative Studio

- brand_profiles
- brand_guidelines
- brand_assets
- design_templates
- design_projects
- design_versions
- generated_images
- video_templates
- video_projects
- video_versions
- video_render_jobs
- media_assets
- asset_licenses

### Marketing Integrations

- integrations
- connected_accounts
- integration_credentials
- integration_sync_jobs
- webhook_events
- social_accounts
- social_posts
- post_versions
- post_schedules
- post_publish_attempts
- social_metrics

### Advertising

- ad_accounts
- ad_campaigns
- ad_groups
- advertisements
- ad_creatives
- ad_metrics
- conversion_events
- optimization_rules
- optimization_recommendations
- optimization_actions
- budget_policies

### CRM and Communications

- leads
- contacts
- lead_sources
- lead_activities
- lead_assignments
- lead_scores
- pipelines
- pipeline_stages
- appointments
- suppression_lists
- conversations
- messages
- whatsapp_accounts
- whatsapp_templates
- phone_numbers
- call_records
- call_transcripts
- call_outcomes
- email_campaigns
- email_templates
- email_lists

### Automation and Operations

- workflows
- workflow_versions
- workflow_nodes
- workflow_edges
- workflow_runs
- workflow_step_runs
- tasks
- task_comments
- approvals
- notifications
- reports
- report_schedules
- landing_pages
- forms
- form_submissions
- support_tickets
- support_messages

Do not blindly create all tables before validating actual relationships and module requirements.

Produce:

- Entity Relationship Diagram.
- Table definitions.
- Primary keys.
- Foreign keys.
- Unique constraints.
- Composite tenant-aware constraints.
- Indexing strategy.
- RLS policies.
- Storage access policies.
- Data retention policies.
- Migration files.
- Seed data.

Use UUID identifiers, UTC timestamps and appropriate PostgreSQL data types.

Store financial values using precise numeric or integer minor-unit representations rather than floating-point arithmetic.

---

## 47. SECURITY AND COMPLIANCE

Security is mandatory.

Implement:

- Supabase Authentication.
- Email verification.
- Password reset.
- Multi-factor authentication.
- Secure session handling.
- RBAC.
- Tenant isolation.
- Row Level Security.
- Server-side authorization.
- Subscription entitlement enforcement.
- Rate limiting.
- Input validation.
- CSRF protection where applicable.
- XSS protection.
- Content Security Policy.
- Secure file upload validation.
- Malware scanning where appropriate.
- Encryption in transit.
- Encryption at rest.
- Encrypted integration credentials.
- Secret rotation.
- Webhook signature verification.
- Webhook replay protection.
- Idempotency.
- Audit logging.
- Backup and recovery.
- Data export.
- Data deletion.
- Configurable retention.

Never expose Supabase service-role credentials, advertising tokens, telephony credentials, payment secrets or AI API keys to frontend applications.

Use secure secret management.

AI agents must not directly execute arbitrary SQL, shell commands or unrestricted network requests.

Use a controlled tool registry with validated input schemas and permission checks.

Protect against:

- Prompt injection.
- Cross-tenant data leakage.
- Unauthorized publishing.
- Unauthorized advertising expenditure.
- Unauthorized customer messaging.
- SSRF.
- Malicious document uploads.
- Privilege escalation.
- Subscription bypass.
- Payment manipulation.
- Duplicate external actions.
- Quota race conditions.
- Registration abuse.

Design for applicable Indian privacy requirements and other jurisdiction-specific obligations.

---

## 48. REPOSITORY ARCHITECTURE

Create a well-organized monorepo.

Recommended structure:

    vorynto-ai/
      apps/
        website/
        dashboard/
        admin/
        mobile/
      services/
        ai-api/
        agent-orchestrator/
        ai-worker/
        media-worker/
        voice-service/
        integration-worker/
      packages/
        ui/
        types/
        validation/
        auth/
        permissions/
        entitlements/
        billing/
        api-client/
        integration-sdk/
        design-engine/
        workflow-engine/
      supabase/
        migrations/
        functions/
        seed.sql
        tests/
      knowledge/
        global/
        industry-packs/
        design-principles/
        marketing-playbooks/
        evaluation-datasets/
      infrastructure/
        docker/
        coolify/
        monitoring/
      docs/
      tests/
      scripts/
      .github/

Use pnpm workspaces or an appropriate monorepo management system.

The website, dashboard and admin portal may share a Next.js deployment initially through clearly separated route groups if that simplifies the MVP.

Maintain clear module boundaries.

Avoid duplicated business logic between web, mobile and background services.

---

## 49. DOMAIN AND APPLICATION STRUCTURE

Support configurable deployment domains.

Suggested structure:

- Main domain: Public SaaS website.
- app subdomain: Company dashboard.
- admin subdomain: Super Admin portal.
- api subdomain: Backend API.
- status subdomain: System status.
- docs subdomain: Documentation and help center.

Use secure authentication across applications.

Do not broadly share authentication cookies across subdomains unless required and securely configured.

Keep all production domains configurable through environment settings.

---

## 50. TESTING AND QUALITY ASSURANCE

Implement:

- Unit tests.
- Integration tests.
- API tests.
- End-to-end tests.
- Database RLS tests.
- Tenant isolation tests.
- Subscription entitlement tests.
- Checkout tests.
- Payment webhook tests.
- Provisioning tests.
- OAuth integration tests.
- Background job tests.
- AI evaluation tests.
- Prompt injection tests.
- Security tests.
- Performance tests.
- Mobile tests.

Use Playwright for web end-to-end testing and appropriate Flutter testing tools.

Test critical scenarios:

- A visitor can register and subscribe successfully.
- A verified payment creates exactly one company workspace.
- Failed payments do not activate paid subscriptions.
- Duplicate webhooks do not create duplicate tenants or invoices.
- Customers can access only subscribed services.
- Staff cannot purchase upgrades without permission.
- Company A cannot access Company B data.
- Suspended companies cannot execute restricted operations.
- Staff cannot access unauthorized brands.
- Subscription limits cannot be bypassed.
- Concurrent operations cannot exceed quotas.
- AI agents cannot exceed approved budgets.
- Failed webhooks do not create duplicate leads.
- Retried publishing jobs do not create duplicate posts.
- AI agents cannot send unauthorized messages.
- Integration tokens remain inaccessible to clients.
- Subscription upgrades correctly update entitlements.
- Subscription expiry blocks restricted actions.
- Downgrades do not silently delete customer data.

---

## 51. OBSERVABILITY AND INFRASTRUCTURE MONITORING

Implement:

- Structured application logs.
- Error tracking.
- Distributed tracing.
- Health endpoints.
- Worker monitoring.
- Queue monitoring.
- Database performance monitoring.
- GPU monitoring.
- AI inference monitoring.
- API rate-limit monitoring.
- Integration health monitoring.
- Storage monitoring.
- Payment monitoring.
- Provisioning monitoring.
- Alerts.

Use suitable OpenTelemetry-compatible tooling.

Create backup and disaster recovery documentation.

Implement backup verification and recovery testing.

---

## 52. DEVELOPMENT ROADMAP

Do not attempt to generate the entire application in one response.

Develop incrementally in clearly defined phases.

### Phase 1 — Architecture and SaaS Foundation

- Product requirements.
- Architecture documentation.
- Repository initialization.
- Supabase setup.
- Authentication.
- Tenant isolation.
- RBAC.
- Super Admin portal.
- Company portal.
- Company creation.
- Subscription plan management.
- Entitlement engine.
- Audit logs.

### Phase 2 — Public Website and Customer Acquisition

- Public website.
- Website CMS.
- Service pages.
- Industry pages.
- Dynamic pricing page.
- Plan comparison.
- Customer registration.
- Email verification.
- Checkout.
- Razorpay integration.
- Subscription lifecycle.
- Automated tenant provisioning.
- Customer billing portal.
- Add-on marketplace.
- Onboarding wizard.

### Phase 3 — AI Intelligence Foundation

- AI provider abstraction.
- Local model integration.
- Knowledge base.
- Document ingestion.
- RAG.
- Agent framework.
- Master AI Orchestrator.
- AI Command Center.
- Approval system.
- Background job infrastructure.
- AI usage monitoring.

### Phase 4 — Creative and Content Studio

- Brand DNA.
- Asset management.
- Graphic design editor.
- Design templates.
- AI poster generation.
- Content generation.
- Video templates.
- Video rendering.
- Creative approval workflows.

### Phase 5 — Social Media Management

- OAuth integrations.
- Account management.
- Content calendar.
- Scheduling.
- Publishing.
- Social analytics.
- Engagement management.

### Phase 6 — CRM and WhatsApp

- Lead management.
- Sales pipelines.
- Lead assignment.
- Lead scoring.
- WhatsApp integration.
- AI chatbot.
- Human handover.
- Appointment management.

### Phase 7 — Advertising Management

- Meta Ads integration.
- Google Ads integration.
- Campaign reporting.
- Optimization recommendations.
- Budget guardrails.
- Controlled automation.

### Phase 8 — Advanced Marketing Modules

- SEO.
- AEO.
- GEO.
- Email marketing.
- Landing page builder.
- Form builder.
- Competitor intelligence.
- Advanced reporting.

### Phase 9 — Voice AI and Automation

- Telephony integration.
- Speech recognition.
- Text-to-speech.
- AI calling.
- Workflow builder.
- Cross-module automation.
- Controlled autonomous operations.

### Phase 10 — Flutter Mobile Application

- Flutter architecture.
- Authentication.
- Dashboard.
- CRM.
- AI Command Center.
- Approvals.
- WhatsApp inbox.
- Campaign monitoring.
- Push notifications.
- Subscription monitoring.

### Phase 11 — Production Readiness

- Security audits.
- Performance optimization.
- Load testing.
- AI evaluations.
- Integration validation.
- Billing validation.
- Backup and recovery.
- Deployment.
- User documentation.
- Administrator documentation.

---

## 53. CLAUDE DEVELOPMENT INSTRUCTIONS

Before writing implementation code:

1. Analyze all requirements.
2. Inspect the existing repository if available.
3. Identify architectural risks.
4. Identify external API approval requirements.
5. Identify commercial licensing requirements.
6. Identify infrastructure and GPU requirements.
7. Define the MVP.
8. Define the full product roadmap.
9. Create architecture diagrams.
10. Create the database ERD.
11. Create the permission matrix.
12. Create the subscription entitlement matrix.
13. Create the AI agent capability matrix.
14. Create the integration capability matrix.
15. Create the customer registration and payment flow.
16. Create the tenant provisioning flow.
17. Create the website sitemap.
18. Create the detailed implementation backlog.

Maintain the following documentation files:

- CLAUDE.md
- README.md
- docs/PRODUCT_REQUIREMENTS.md
- docs/ARCHITECTURE.md
- docs/DATABASE_SCHEMA.md
- docs/AI_ARCHITECTURE.md
- docs/SECURITY.md
- docs/API_CONTRACTS.md
- docs/INTEGRATIONS.md
- docs/SUBSCRIPTION_ENGINE.md
- docs/BILLING_ARCHITECTURE.md
- docs/TENANT_PROVISIONING.md
- docs/WEBSITE_CMS.md
- docs/DEPLOYMENT.md
- docs/DEVELOPMENT_ROADMAP.md
- docs/TESTING.md
- docs/DECISIONS.md
- docs/PROGRESS.md
- docs/KNOWN_ISSUES.md

Maintain an updated development progress tracker.

For every development task:

- Explain the intended implementation briefly.
- Inspect existing files before editing.
- Reuse existing components.
- Write production-quality code.
- Create required database migrations.
- Implement validation.
- Implement authorization.
- Implement subscription enforcement.
- Write appropriate tests.
- Run linting.
- Run type checking.
- Run relevant tests.
- Fix discovered errors.
- Update documentation.
- Report completed work.
- Report unresolved issues.
- Recommend the next implementation task.

Do not use placeholder buttons that do nothing.

Do not present mock data as real integration data.

Do not hardcode secrets.

Do not claim an integration is functional until it has been tested with authorized credentials or clearly identified as a sandbox implementation.

Do not remove working functionality without justification.

Do not perform destructive database operations without explicit approval.

Do not deploy to production, publish live marketing content, spend advertising money or initiate real customer communications without appropriate authorization.

When external credentials are unavailable, implement the adapter interface, sandbox fixtures and integration tests, then document the exact steps required for live activation.

Make reasonable, reversible technical decisions independently.

Record significant decisions in the architecture decision log.

---

## 54. DEFINITION OF DONE

A module is complete only when:

- Database migrations are implemented.
- Tenant isolation is verified.
- Permissions are enforced.
- Subscription limits are enforced.
- Backend functionality is implemented.
- Frontend functionality is implemented.
- Loading states are implemented.
- Error states are implemented.
- Audit logging is implemented where required.
- Automated tests pass.
- Documentation is updated.
- Integration status is accurately reported.
- Security requirements are satisfied.

The customer acquisition system is complete only when a new customer can visit the public website, register, select a subscription, complete a verified payment, receive an automatically provisioned workspace and access the correct subscribed services without manual intervention from Vorynto.

---

## 55. START DEVELOPMENT

Begin by creating the complete technical architecture and implementation roadmap for Vorynto AI.

Initialize the repository and begin Phase 1.

The first working commercial foundation must include:

- Public-facing SaaS website.
- Public service pages.
- Dynamic pricing page.
- Customer signup.
- Customer login.
- Email verification.
- Subscription selection.
- Secure checkout.
- Payment gateway sandbox integration.
- Payment verification.
- Automated tenant provisioning.
- Company Owner creation.
- Company onboarding.
- Super Admin login.
- Super Admin dashboard.
- Company management.
- Subscription plan creation.
- Subscription assignment.
- Company user invitations.
- Custom roles and permissions.
- Brand and project management.
- Subscription entitlement enforcement.
- Locked and unlocked module states.
- Usage tracking.
- Customer billing portal.
- Secure tenant isolation.
- Company dashboard.
- Basic audit logs.

Complete and verify the SaaS commercial foundation before investing heavily in advanced AI modules.

Use Claude as the development engineer, not as a mandatory runtime AI provider.

The production platform should primarily use proprietary knowledge bases, deterministic processing, reusable templates, local AI models and controlled external AI services.

The final objective is a secure, scalable, commercially viable, production-ready, self-service, AI-powered Digital Marketing SaaS platform owned and operated by Vorynto Pvt. Ltd.
