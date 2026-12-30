# Website and content

## Sitemap

`/`, `/features`, `/agents`, `/services/*` (13), `/industries`, `/industries/*` (15), `/pricing`, `/faq`, `/about`, `/contact`, `/demo`, `/status`, `/legal/*`. `/sitemap.xml` is generated from the same lists.

## Where content lives

| Content | Source | Who changes it |
|---|---|---|
| Plans, prices, limits, add-ons, coupons | Database | Staff, in Super Admin |
| Product name, colours, contacts, announcement bar | Database | Staff, in Super Admin |
| Module release labels | Database | Staff, in Super Admin |
| Page copy, services, industries, FAQs, legal text | `apps/web/src/lib/content` | A developer |

A page-editing CMS is **planned** for Phase 2: versioned sections, preview, publish and roll back, plus blog and case studies. The help centre exists already, with its own editor in Super Admin.

## Rules

- No invented testimonials, logos, numbers or case studies.
- No promise of rankings or of appearing in AI answers.
- Nothing is described as available until its release status says so.
- Search engines are blocked unless `APP_ENV=production`.
- Legal pages are drafts. A lawyer must approve them before launch.
