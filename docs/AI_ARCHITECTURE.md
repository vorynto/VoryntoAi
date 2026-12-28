# AI architecture

**Nothing in this document is built.** What exists is the ground it stands on: permissions, brand scope, metering and audit.

## Design

```mermaid
flowchart TB
  G[Goal from a person] --> O[Orchestrator]
  O --> A1[Specialist agents]
  A1 --> T[Tool gateway]
  T -->|authorize_action| P{Allowed?}
  P -->|reserve_usage| R{Within quota?}
  R --> Q{Needs approval?}
  Q -->|yes| H[Person decides]
  Q -->|no| E[Run]
  H --> E
  E --> L[consume_usage and audit]
```

- Agents never touch the database or outside services directly. The tool gateway checks every call.
- Text read from websites, documents or messages is data. It cannot grant a permission.
- Models are reached through one interface. Order of preference: rule, template, cache, small local model, larger model.
- Knowledge is stored per tenant (pgvector). Tenant data never trains a shared model without written consent.
- Publishing, spending and contacting customers need approval by default.

## Agent capability matrix (planned)

| Agent | May read | May propose | Always needs approval |
|---|---|---|---|
| Orchestrator | Goals, plan state | Task plans | Starting a plan that spends |
| Marketing Strategist | Business profile, results | Plans, budgets | Budgets |
| Creative Director | Brand rules, drafts | Direction, reviews | None |
| Graphic Designer | Brand assets | Designs | Publishing |
| Video Producer | Brand assets | Scripts, videos | Publishing |
| Content Writer | Brand voice, documents | Copy | Publishing |
| Social Media Manager | Calendar, results | Schedules | Publishing |
| Meta Ads, Google Ads | Campaign data | Changes | Launches and budgets |
| SEO Specialist | Site and search data | Fixes | Site changes |
| Lead Manager | Leads | Scores, assignment | Bulk contact |
| WhatsApp Assistant | Documents, thread | Replies | Bulk messages, templates |
| Voice Assistant | Documents, lead | Calls | Outbound calls |
| Email Marketer | Lists, results | Campaigns | Sending |
| Analyst | All measurements | Reports | None |
| Quality Reviewer | Any draft | Pass or reject | None |

## Autonomy levels

Manual, Assistant, With approval, Controlled autopilot, Advanced autopilot. Level limits are stored per brand and checked in the gateway, not in prompts.
