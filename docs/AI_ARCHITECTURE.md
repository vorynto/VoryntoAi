# AI architecture

Poster and caption writing are built. The orchestrator, the other agents, the tool gateway and the knowledge base are planned.

## Posters, as built

```mermaid
flowchart LR
  B[Brief] -->|request_poster: permission, quota held| Q[(ai_jobs)]
  Q -->|claim_ai_job| W[Worker]
  W -->|copy only| M[Self-hosted, Claude or OpenAI]
  M --> C{Copy check}
  C -->|passes| L[Lay out three designs]
  C -->|fails| N[Next provider, then the customer's own words] --> L
  L -->|complete_poster_job: quota used| V[(design_versions)]
  V --> E[Edit] --> A[Approve] --> X[Download]
```

- **Queue.** A job is leased to one worker with a token. If the worker dies, the lease ends and another takes over. A late result with an old token is ignored. Final failure returns the quota.
- **What a model sees.** The brief's description, offer, date, place and terms, and the brand's name, description, tone and category. Never the phone or website fields, logos or photos.
- **What a model may write.** Eyebrow, headline, supporting line, points, button and a style hint. Its reply must match a schema, then pass a check for length, numbers, links and strong claims.
- **Layout.** `packages/poster` picks three of six templates, fits the text, fixes contrast and reports anything that overlaps or is too small.
- **Record.** Every call is in `ai_runs` with tokens, time, cost and result, without the text.

## Captions, as built

`request_post` queues a `post.write` job on the same queue, with the same providers, budgets, opt-in, copy check and cost log as posters. The model returns one caption and hashtags per channel. A channel that fails the check gets the customer's own words; the others keep theirs. The offer, date, place, contact details and the customer's hashtags are added afterwards exactly as typed.

Shared code: `apps/worker/src/ask.ts` tries the providers, `packages/poster/src/post.ts` assembles captions, and `inventedFact` in `copy.ts` is the check.

## Whole-platform design (planned)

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
- The brand guide goes to the writing model with each brief. A draft with a word to avoid is rejected like any other failed copy check.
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
