import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/form";
import { Progress } from "@/components/progress";
import { Badge, cx, Empty, Field, Notice, PageHeader, Panel, SelectField, Table } from "@/components/ui";
import { dateTime, number } from "@/lib/format";
import { getWorkspace } from "@/lib/session";
import { compare, failureWords, issueWords, pathOf, PLACE, SEVERITY, siteName, type Answer, type IssueItem, type Severity } from "@/lib/site-check";
import { UUID } from "@/lib/studio";
import { aiStatus } from "../../poster_design/brief";
import { cancelCheck, checkSite, deleteSite, hideIssue, makeTask, repeatCheck, saveTopics } from "../actions";
export const metadata = { title: "Website check" };
const STOPPED = { limit: "The site has more pages than one check opens.", time: "The website was slow, so some pages weren’t opened.", busy: "The website asked us to slow down, so we stopped early." };
const views = [["", "What to fix"], ["topics", "Topics"], ["pages", "Pages"]] as const;
export default async function Site({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ view?: string }> }) {
  const { slug, id } = await params; const w = await getWorkspace(slug); const f = w.feature("module.seo"); if (!UUID.test(id) || !f?.has_access || f.release_status === "in_development") notFound();
  const { data: site, error } = await w.db.from("sites").select("id, url, topics, repeats, next_check_at, brands(name, status)").eq("id", id).eq("tenant_id", w.tenant.id).maybeSingle(); if (error) throw new Error(error.message); if (!site) notFound();
  const chosen = (await searchParams).view; const view = views.find((v) => v[0] === chosen)?.[0] ?? ""; const manage = w.can("seo.manage"), base = `/app/${slug}/modules/seo/${id}`;
  const [checks, marks] = await Promise.all([w.db.from("site_checks").select("id, status, failure, answers, topics, pages, known, stopped, by_itself, created_at, finished_at, site_issues(code, severity, count, items)").eq("site_id", id).order("created_at", { ascending: false }).limit(12), w.db.from("site_issue_marks").select("code, hidden, tasks(id, status)").eq("site_id", id)]);
  if (checks.error ?? marks.error) throw new Error((checks.error ?? marks.error)!.message);
  const latest = checks.data![0]; const done = checks.data!.filter((c) => c.status === "done"), c = done[0], before = done[1]; const fields = <><input type="hidden" name="slug" value={slug} /><input type="hidden" name="site" value={id} /></>;
  const again = manage && site.brands?.status === "active" && latest?.status !== "running" && <ActionForm action={checkSite}>{fields}<Submit pendingLabel="Starting…">{c ? "Check again" : "Check now"}</Submit></ActionForm>;
  const mark = new Map(marks.data!.map((m) => [m.code, m])); const order = Object.keys(SEVERITY); const issues = [...(c?.site_issues ?? [])].sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity) || b.count - a.count);
  const open = issues.filter((i) => !mark.get(i.code)?.hidden), hidden = issues.filter((i) => mark.get(i.code)?.hidden); const change = compare(issues.map((i) => i.code), before ? before.site_issues.map((i) => i.code) : null);
  const answers = (c?.answers ?? []) as Answer[]; const pages = view === "pages" && c ? (await w.db.from("site_pages").select("position, url, status, title, words, ms, problems").eq("check_id", c.id).order("position").limit(500)).data ?? [] : [];
  const outside = (url: string, text = pathOf(url)) => <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-link underline">{text}</a>;
  const row = (i: (typeof issues)[number]) => { const words = issueWords(i.code), s = SEVERITY[i.severity as Severity], m = mark.get(i.code), items = i.items as IssueItem[], task = m?.tasks && m.tasks.status !== "done" ? m.tasks : null; return (
    <li key={i.code}><details className="group rounded-xl border bg-surface"><summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5 p-4"><span className="min-w-0 flex-1 font-semibold break-words">{words.title}</span>{change.added.includes(i.code) && <Badge>New</Badge>}{task && <Badge>Has a task</Badge>}<Badge tone={s.tone}>{s.label}</Badge><span className="w-16 text-right text-sm text-muted tabular-nums">{number(i.count)} {i.count === 1 ? "place" : "places"}</span></summary>
      <div className="space-y-4 border-t p-4 text-sm"><p className="max-w-prose">{words.why}</p><p className="max-w-prose"><span className="font-semibold">What to do: </span>{words.how}</p>
        <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border px-3">{items.map((x, n) => <li key={n} className="py-2">{outside(x.url)}{x.status !== undefined && <span className="text-muted"> {x.status ? `(error ${x.status})` : "(no answer)"}</span>}{x.note && <span className="block break-words text-muted">{x.note}</span>}{x.from && <span className="block text-muted">{x.from === "sitemap" ? "Listed in your sitemap" : <>Linked from {outside(x.from)}</>}</span>}</li>)}</ul>{i.count > items.length && <p className="text-muted">Showing the first {items.length}.</p>}
        {manage && <div className="flex flex-wrap items-center gap-3">{task ? <Link href={`/app/${slug}/tasks/${task.id}`} className="font-semibold text-link">Open its task</Link> : w.can("tasks.edit") && <ActionForm action={makeTask}>{fields}<input type="hidden" name="code" value={i.code} /><Submit size="sm" variant="secondary">Make a task</Submit></ActionForm>}<ActionForm action={hideIssue}>{fields}<input type="hidden" name="code" value={i.code} /><input type="hidden" name="hidden" value={String(!m?.hidden)} /><Submit size="sm" variant="ghost">{m?.hidden ? "Show again" : "Hide, it doesn’t apply"}</Submit></ActionForm></div>}
      </div></details></li>); };
  return (
    <><Link href={`/app/${slug}/modules/seo`} className="text-sm font-semibold text-link">All websites</Link>
      <div className="mt-2"><PageHeader title={siteName(site.url)} description={<>{site.brands?.name}{c && `. Checked ${dateTime(c.finished_at ?? c.created_at)}, ${number(c.pages)} ${c.pages === 1 ? "page" : "pages"} opened.`}</>} action={again} /></div>
      <div className="space-y-5">
        {latest?.status === "running" && <Progress url={`/api/site-checks/${latest.id}`} title="Checking your website" takes="This takes one to four minutes. You can leave this page." offline="The service that checks websites isn’t running at the moment. Your check is in the queue and will start when it’s back." workerOnline={(await aiStatus(w)).worker_online} cancel={manage ? { action: cancelCheck, fields: { slug, check: latest.id } } : undefined} />}
        {latest?.status === "failed" && <Notice tone="warn" title="The last check didn’t finish">{failureWords(latest.failure)}</Notice>}
        {!c && !latest && <Empty title="Not checked yet">{manage ? "Choose Check now to start." : "Someone who manages SEO can start a check."}</Empty>}
        {c && <>
          {c.stopped && <Notice>{STOPPED[c.stopped as keyof typeof STOPPED]} We know of {number(c.known)} addresses on this site and opened {number(c.pages)}.</Notice>}
          <nav aria-label="Results" className="flex flex-wrap gap-1.5">{views.map(([k, label]) => <Link key={k} href={k ? `${base}?view=${k}` : base} aria-current={view === k ? "page" : undefined} className={cx("rounded-lg px-3 py-1.5 text-sm font-medium", view === k ? "bg-tint text-link" : "text-muted hover:bg-sunken")}>{label}</Link>)}</nav>
          {view === "" && <>
            {change.gone.length > 0 && <Notice title="Fixed since the last check">{change.gone.map((x) => issueWords(x).title).join(", ")}</Notice>}
            {open.length ? <ul className="space-y-3">{open.map(row)}</ul> : <Empty title="Nothing to fix">{hidden.length ? "Everything left is hidden below." : "We found none of the problems we look for."}</Empty>}
            {hidden.length > 0 && <details><summary className="cursor-pointer text-sm font-semibold text-muted">Hidden ({hidden.length})</summary><ul className="mt-3 space-y-3">{hidden.map(row)}</ul></details>}
            <p className="max-w-prose text-sm text-muted">This looks at what your pages send to visitors. It doesn’t know your position on Google, and nobody can promise one.</p>
          </>}
          {view === "pages" && <Panel title="Pages opened"><Table head={["Page", "Title", "Words", "Time", "Things to fix"]}>{pages.map((p) => <tr key={p.position}><td className="max-w-64">{outside(p.url)}</td><td className="max-w-72 break-words">{p.status === 200 ? p.title || <span className="text-muted">No title</span> : <Badge tone="danger">{p.status ? `Error ${p.status}` : "No answer"}</Badge>}</td><td>{p.status === 200 && number(p.words)}</td><td className="whitespace-nowrap">{p.status === 200 && `${(p.ms / 1000).toFixed(1)} s`}</td><td>{p.problems || ""}</td></tr>)}</Table></Panel>}
        </>}
        {view === "topics" && c && <Panel title="Topics" description="What customers ask for, and the page on your site that covers it. The title is the strongest place for a topic, then a heading.">
          {answers.length > 0 ? <ul className="mb-6 divide-y text-sm">{answers.map((a) => <li key={a.topic} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5"><span className="font-medium break-words">{a.topic}</span>{a.url && a.place ? <span className="flex items-center gap-3">{outside(a.url)}<Badge tone={a.place === "text" ? "warn" : "good"}>{PLACE[a.place]}</Badge></span> : <Badge tone="danger">No page covers this</Badge>}</li>)}</ul> : <p className="mb-6 text-sm text-muted">The last check had no topics to look for.</p>}
          {JSON.stringify(c.topics) !== JSON.stringify(site.topics) && <div className="mb-5"><Notice>You changed the list after this check. Check again to see the result.</Notice></div>}
          {manage ? <ActionForm action={saveTopics} className="space-y-4">{fields}<Field label="Your topics" hint="One on each line, up to 30. Write them the way a customer would say them." htmlFor="topics"><textarea id="topics" name="topics" rows={8} maxLength={3000} defaultValue={site.topics.join("\n")} aria-describedby="topics-hint" className="field" /></Field><Submit size="sm">Save topics</Submit></ActionForm> : null}
        </Panel>}
        {done.length > 1 && view === "" && <Panel title="Earlier checks"><Table head={["When", "Pages", "Fix first", "Worth fixing", "Nice to have"]}>{done.map((d) => <tr key={d.id}><td className="whitespace-nowrap">{dateTime(d.created_at)}{d.by_itself && <span className="block text-muted">By itself</span>}</td><td>{number(d.pages)}</td>{order.map((k) => <td key={k}>{d.site_issues.filter((i) => i.severity === k).length}</td>)}</tr>)}</Table></Panel>}
        {manage && view === "" && <Panel title="Check by itself" description={site.repeats && site.next_check_at ? `Next check: ${dateTime(site.next_check_at)}.` : "We’ll tell you only when something urgent is new."}><ActionForm action={repeatCheck} className="flex flex-wrap items-end gap-3">{fields}<div className="w-56"><SelectField label="How often" name="every" defaultValue={site.repeats ?? ""} options={[{ value: "", label: "Only when asked" }, { value: "week", label: "Every week" }, { value: "month", label: "Every month" }]} /></div><Submit variant="secondary">Save</Submit></ActionForm></Panel>}
        {manage && <ActionForm action={deleteSite} confirm="Remove this website and its checks?">{fields}<Submit size="sm" variant="danger">Remove website</Submit></ActionForm>}
      </div></>
  );
}
