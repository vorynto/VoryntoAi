# AI architecture

Poster and caption writing, a planner (the Command Center), the WhatsApp assistant, a phone assistant for practice calls, a support assistant and saved facts are built. Facts can be taken from uploaded documents. The other agents and autopilot are planned.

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

## Month plans, as built

`request_post_plan` works out the posting days, holds one AI credit and queues a `post.plan` job. The worker asks a model for one idea a day, or uses `monthByRules` in `packages/poster/src/month.ts`. `approve_post_plan` turns ideas into `post.write` jobs.

- **What a model sees.** The focus, the days, titles and days of campaigns and events, titles of recent posts, the brand guide and up to 12 facts. Not calendar notes, meetings or deadlines.
- **What is checked.** The sentence check used for plans, repeats, words to avoid, and festivals nobody mentioned. An idea that fails leaves its day empty. An offer must appear word for word in the record.

## Command Center, as built

`request_command` picks up to ten saved facts that share words with the request, holds one AI credit and queues a `command.plan` job. The worker asks a model for a plan, or uses `planByRules` in `packages/poster/src/plan.ts` when no model may be used. `complete_command_job` stores the steps as proposals.

- **What a model sees.** The request, the matching facts, the brand guide, today's date and the kinds of step this person can use. Facts are sent as written, so a phone number in a fact is sent too. As everywhere, an outside provider is used only if the company allowed it.
- **What a model can do.** Return a list from five fixed kinds of step, a short answer, and the names of things it can't plan. It has no tools.
- **What is checked.** Printed details must appear word for word in the request or facts. Sentences with new numbers, links or strong claims are removed. Dates must be real and within a year. Kinds this person can't use become an explanation.
- **Approval.** `run_command` takes the plan's version, so only what was on the screen runs. Each step goes through `request_poster`, `request_post`, `save_task`, `save_calendar_entry` or `request_site_check`, which repeat every check. Drafts still need their own approval.

## WhatsApp assistant, as built

A customer's message waits three seconds, so several quick ones share a reply. It holds one AI credit and queues a `whatsapp.reply` job, which goes ahead of other work and is given up after ten minutes.

- **What a model sees.** The last 12 text messages, matching facts and the brand guide. Not the customer's name or number, except where they typed it themselves.
- **What it may return.** Answer, hello, thanks or person, with the numbers of the facts it used and whether it is sure. Hello and thanks use our fixed texts.
- **What is checked.** An answer needs a fact, and every number, link and strong claim must be in the facts it named. The database checks again that the facts belong to the company and brand.
- **When it stops.** The reply is dropped if the customer has written again or a person has answered. A failure, a doubt or a missing credit hands the chat to a person.

## Phone assistant, as built (practice calls)

The database holds the script and decides what is said next. Each thing the caller says queues a `call.turn` job, ahead of all other work. The first one that succeeds uses the call's single credit.

- **What a model returns.** What the caller wants (carry on, a person, stop, goodbye), whether they answered or asked something, and a reply with the facts behind it.
- **What is checked.** The same as for WhatsApp. A reply that fails is dropped, the question is noted for the team, and the call goes on.
- **What it can't do.** Change the script, supply the caller's answer, or skip the words that say it is automated. "Stop" and "a person" in plain words are caught by rules before any model is asked.
- **When it is slow or fails.** The script carries on by rules. After 30 seconds the caller can speak again without waiting.

## Support assistant, as built

- **What a model sees.** The question, the one before it with its answer, and up to six matching published articles, or every article that fits when none match. Nothing about the company or the person.
- **What is checked.** An answer needs an article, and every number and strong claim must be in it. The database checks again that the article was one it was given and is still published.
- **When it can't answer.** Matching articles are listed and our team is offered. Questions about someone's own account always go that way.
- **Cost.** Ours, not the customer's. It is limited per person and company each day, and by the provider's daily budget. A company that hasn't allowed outside AI gets articles only.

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
- Words from uploaded documents are used only after a person keeps them as facts. Facts are matched by word. Search by meaning (pgvector) is planned. Tenant data never trains a shared model without written consent.
- Publishing, spending and contacting customers need approval by default.

## Agent capability matrix (planned)

| Agent | May read | May propose | Always needs approval |
|---|---|---|---|
| Orchestrator | Goals, plan state | Task plans | Starting a plan that spends |
| Marketing Strategist | Business profile, results | Plans, budgets | Budgets |
| Creative Director | Brand rules, drafts | Direction, reviews | None |
| Graphic Designer | Brand assets | Designs | Publishing |
| Video Producer (writes scripts today) | Brief, brand rules | Scenes: heading, small words, spoken line | Every finished video |
| Content Writer | Brand voice, documents | Copy | Publishing |
| Social Media Manager | Calendar, results | Schedules | Publishing |
| Meta Ads, Google Ads (writes words today, reads no results) | Brief, brand rules | Headlines, texts, keywords | Every plan and its budget |
| SEO Specialist | Site and search data | Fixes | Site changes |
| Lead Manager | Leads | Scores, assignment | Bulk contact |
| WhatsApp Assistant | Documents, thread | Replies | Bulk messages, templates |
| Voice Assistant | Documents, lead | Calls | Outbound calls |
| Email Marketer (writes words today, reads no lists or results) | Brief, brand rules | Subject, text | Every email |
| Analyst | All measurements | Reports | None |
| Quality Reviewer | Any draft | Pass or reject | None |

## Autonomy levels

Manual, Assistant, With approval, Controlled autopilot, Advanced autopilot. Level limits are stored per brand and checked in the gateway, not in prompts.
