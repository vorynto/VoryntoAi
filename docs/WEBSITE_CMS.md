# Website and content

## Sitemap

`/`, `/features`, `/agents`, `/services/*` (13), `/industries`, `/industries/*` (15), `/pricing`, `/faq`, `/about`, `/contact`, `/demo`, `/status`, `/legal/*`, `/blog` and `/blog/*` once a post is published, and extra pages at the top level. `/sitemap.xml` is generated from the same lists.

## Where content lives

| Content | Source | Who changes it |
|---|---|---|
| Plans, prices, limits, add-ons, coupons | Database | Staff, in Super Admin |
| Product name, colours, contacts, announcement bar | Database | Staff, in Super Admin |
| Module release labels | Database | Staff, in Super Admin |
| Blog posts, extra pages, moved addresses | Database | Staff, in Super Admin, Website and blog |
| Words on Home, About, Contact, services, industries, FAQs, footer, legal pages | Database over the originals in `apps/web/src/lib/content` | Staff, in the same place |
| Features, AI agents and Pricing page text, search titles of built-in pages, page layout | Code | A developer |
| Help articles | Database | Staff, in Super Admin |

## How it works

- `site_docs` has one row for each post, page or built-in page. Every save adds a row to `site_doc_versions`. Visitors get `live_version`, never a later draft.
- The originals for built-in pages are in `lib/content/words.ts`. Only boxes that differ are stored. An empty box, a page taken down, or a database that can't be reached brings the original back.
- Preview uses Next.js draft mode in one browser. The database still checks `website.edit` on each read, so the preview cookie alone shows nothing.
- `website.edit` saves drafts. `website.publish` changes what visitors see. Super Admin, Platform Admin and Content Admin have both.
- Changing the address of something published adds a redirect. Redirects only apply where nothing else is, and can't form a circle.
- Text is plain, with headings, lists and links. HTML is never run. Links go only to our own pages or to https addresses.
- Pictures are re-encoded as JPEG, kept in the private `website-files` bucket and served from `/images`.
- Publishing the privacy policy, terms or refund policy changes the version recorded when someone agrees to it. The page is marked as a draft until the "who approved this" box is filled in.

## Rules

- No invented testimonials, logos, numbers or case studies.
- No promise of rankings or of appearing in AI answers.
- Nothing is described as available until its release status says so.
- Search engines are blocked unless `APP_ENV=production`.
- Case studies and customer quotes may be added as pages only when they are real and the customer has agreed.
- Legal pages are drafts. A lawyer must approve them before launch.
