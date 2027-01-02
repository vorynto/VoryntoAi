import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import 'home.dart';
import 'talk.dart' show Bubble;

final _report = FutureProvider.autoDispose.family<Seen<Rec>, int>((ref, days) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider), day = today();
  return look(ref, 'report', () async => (await ref.watch(dbProvider).rpc<dynamic>('marketing_report', params: {'p_tenant': w.id, 'p_from': addDays(day, 1 - days), 'p_to': day, 'p_brand': b}) as Map).cast<String, dynamic>());
});

/// Days grouped so the bars stay readable: single days up to a month, then weeks.
List<({String from, String to, int leads})> bars(List<Rec> days) {
  final size = days.length <= 31 ? 1 : 7;
  return [for (var i = 0; i < days.length; i += size) () {
    final part = days.skip(i).take(size).toList();
    return (from: part.first['day'] as String, to: part.last['day'] as String, leads: part.fold(0, (n, d) => n + (d['leads'] as int)));
  }()];
}

class LeadBars extends StatelessWidget {
  const LeadBars(this.days, {super.key});
  final List<Rec> days;
  @override
  Widget build(BuildContext context) {
    final list = bars(days), top = list.fold(1, (m, b) => b.leads > m ? b.leads : m), best = list.reduce((a, b) => b.leads > a.leads ? b : a);
    String name(({String from, String to, int leads}) b) => b.from == b.to ? shortDay(b.from) : '${shortDay(b.from)} to ${shortDay(b.to)}';
    return Semantics(label: 'New leads, ${shortDay(list.first.from)} to ${shortDay(list.last.to)}. The most was ${best.leads}, ${name(best)}.', child: ExcludeSemantics(child: Column(children: [
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text('Most: ${number(best.leads)}', style: context.text.bodySmall), Text('Touch a bar to read it', style: context.text.bodySmall)]),
      const SizedBox(height: 6),
      SizedBox(height: 120, child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [for (final b in list) Expanded(child: Tooltip(triggerMode: TooltipTriggerMode.tap, message: '${name(b)}: ${number(b.leads)}', child: SizedBox(height: 120, child: Align(alignment: Alignment.bottomCenter, child: Container(height: b.leads == 0 ? 1 : 118 * b.leads / top, margin: const EdgeInsets.symmetric(horizontal: 1), decoration: BoxDecoration(color: b.leads == 0 ? context.tone.line : Theme.of(context).colorScheme.primary, borderRadius: const BorderRadius.vertical(top: Radius.circular(4))))))))])),
      const SizedBox(height: 4),
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text(shortDay(list.first.from), style: context.text.bodySmall), Text(shortDay(list.last.to), style: context.text.bodySmall)]),
    ])));
  }
}

class Reports extends ConsumerStatefulWidget {
  const Reports({super.key});
  @override
  ConsumerState<Reports> createState() => _ReportsState();
}

class _ReportsState extends ConsumerState<Reports> {
  String days = '30';
  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, n = int.parse(days);
    return Scaffold(appBar: AppBar(title: const Text('Reports')), body: Column(children: [
      Padding(padding: const EdgeInsets.only(left: 16), child: Views(days, const {'7': 'Last 7 days', '30': 'Last 30 days', '90': 'Last 90 days'}, (v) => setState(() => days = v))),
      Expanded(child: Showing<Rec>(of: _report(n), again: () => ref.invalidate(_report(n)), builder: (r) {
        final t = r['now'] as Map, b = r['before'] as Map, spend = t['spend'] as num, leads = t['leads'] as num, people = r['people'] as List?;
        (String, String, String) f(String name, String k) => (name, number(t[k] as num), change(t[k] as num, b[k] as num));
        String line(Rec c) => ['${number(c['leads'] as num)} leads', '${number(c['won'] as num)} won', if ((c['spend'] as num) > 0) '${money(c['spend'] as num)} spent${c['estimated'] == true ? ' (estimated)' : ''}'].join(', ');
        return [
          Panel(title: 'In short', note: '${shortDay(r['from'] as String)} to ${shortDay(r['to'] as String)}, next to the same length of time before', children: [Figures([
            f('New leads', 'leads'), f('Sales won', 'won'),
            ('Sales value', money(t['won_value'] as num), 'Entered on leads'),
            ('Ad spend', spend == 0 ? '–' : money(spend), spend == 0 ? 'Not entered' : t['spend_estimated'] == true ? 'Entered by hand, partly estimated' : 'Entered by hand'),
            ('Cost per lead', spend == 0 || leads == 0 ? '–' : money((spend / leads).round()), spend == 0 || leads == 0 ? 'Needs spend and leads' : 'Worked out from both'),
            f('Posts posted', 'posts'), ('Page views', number(t['views'] as num), 'Approximate'), f('Page enquiries', 'enquiries'),
          ])]),
          Panel(title: 'New leads', children: [if (leads == 0) const Empty('No leads in this time', 'The chart fills as enquiries arrive.') else LeadBars(rows(r['days']))]),
          for (final (k, name) in const [('channels', 'Where they came from'), ('campaigns', 'Campaigns')]) if (rows(r[k]).isNotEmpty) Panel(title: name, children: ruled([for (final c in rows(r[k])) Item(title: k == 'channels' ? sources[c['key']] ?? '${c['key']}' : '${c['key']}', sub: line(c))])),
          if (people != null && people.isNotEmpty) Panel(title: 'People', children: ruled([for (final p in rows(people)) Item(title: p['name'] as String? ?? 'No owner', sub: '${number(p['leads'] as num)} leads, ${number(p['waiting'] as num)} not contacted, ${number(p['won'] as num)} won')])),
          Text('Counted ${dateTime(r['made_at'])}.', style: context.text.bodySmall),
          TextButton(onPressed: () => openSite(context, '/app/${w!.slug}/modules/analytics'), child: const Text('See everything on the website')),
        ];
      })),
    ]));
  }
}

final _plans = FutureProvider.autoDispose.family<Seen<List<dynamic>>, String>((ref, view) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider);
  return look(ref, 'campaigns', () {
    final x = ref.watch(dbProvider).from('ad_plans').select('id, name, platform, status, daily_budget_minor, from_day, to_day, brands(name)').eq('tenant_id', w.id).brand(b);
    return (view == 'live' ? x.eq('status', 'live') : view == 'ended' ? x.eq('status', 'ended') : x.inFilter('status', const ['writing', 'draft', 'in_review', 'changes_requested', 'approved'])).order('updated_at', ascending: false).limit(60);
  });
});
const _typed = 'No advertising account is connected. Results are typed in by your team, and nothing here starts, stops or changes an ad.';

class Campaigns extends ConsumerStatefulWidget {
  const Campaigns({super.key});
  @override
  ConsumerState<Campaigns> createState() => _CampaignsState();
}

class _CampaignsState extends ConsumerState<Campaigns> {
  String view = 'live';
  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Ad campaigns')), body: Column(children: [
    Padding(padding: const EdgeInsets.only(left: 16), child: Views(view, const {'live': 'Running', 'next': 'Being prepared', 'ended': 'Ended'}, (v) => setState(() => view = v))),
    Expanded(child: Showing<List<dynamic>>(of: _plans(view), again: () => ref.invalidate(_plans(view)), builder: (d) => [
      const Notice(_typed),
      if (rows(d).isEmpty) Empty(view == 'live' ? 'Nothing is running' : 'Nothing here', 'Campaigns are planned on the website.')
      else Panel(children: ruled([for (final p in rows(d)) Item(title: p['name'] as String, sub: '${adPlaces[p['platform']]}, ${(p['brands'] as Map?)?['name']}\n${money(p['daily_budget_minor'] as num)} a day, until ${shortDay(p['to_day'] as String)}', end: Pill(adStatus[p['status']] ?? '', mood: moodOf(p['status'] as String)), onTap: () => context.push('/campaigns/${p['id']}'))])),
    ])),
  ]));
}

final _plan = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  return look(ref, 'campaign', () async {
    final p = await db.from('ad_plans').select('*, brands(name)').eq('id', id).eq('tenant_id', w.id).maybeSingle();
    if (p == null) throw const FormatException('This campaign was removed.');
    final ran = const ['live', 'ended'].contains(p['status']);
    return {'plan': p, 'seen': ran ? await db.rpc<dynamic>('ad_advice', params: {'p_plan': id}) : null, 'entries': ran ? await db.from('ad_spend').select('id, from_day, to_day, amount_minor, clicks, results').eq('plan_id', id).order('from_day', ascending: false).limit(60) : const <dynamic>[]};
  });
});

/// What was noticed about a campaign, in a sentence. The database does the arithmetic.
(String, Mood)? advice(Rec a, String platform) {
  String m(String k) => money(a[k] as num? ?? 0);
  final tool = adPlaces[platform];
  return switch (a['code']) {
    'past_end' => ('This was meant to end on ${shortDay('${a['day']}')}. If it’s still on in $tool, it’s still spending. Stop it there, then mark it as ended on the website.', Mood.bad),
    'stale' => (a['day'] == null ? 'No results have been entered yet. Copy the first week’s numbers from $tool.' : 'The last day entered is ${shortDay('${a['day']}')}. Copy the newer numbers from $tool.', Mood.warn),
    'over_total' => ('${m('spend')} has been spent, against ${m('planned')} approved for the whole plan. Stop the ad or ask for a new approval.', Mood.bad),
    'early' => ('Too early to judge: ${a['days']} days of results. Wait for at least 7 before you change anything.', Mood.plain),
    'fast' => ('Spending faster than planned: about ${m('per_day')} a day, against ${m('planned')} approved.', Mood.warn),
    'slow' => ('Spending much less than planned: about ${m('per_day')} a day, out of ${m('planned')}.', Mood.plain),
    'nothing' => ('${m('spend')} spent without a result, when you hoped for one every ${m('target')}. Check that results are being counted and that the page works.', Mood.bad),
    'dear' => ('Results cost ${m('cost')} each, against the ${m('target')} you wanted. Try different words or a tighter audience.', Mood.warn),
    'cheap' => ('Doing better than you hoped: ${m('cost')} each, against ${m('target')}. You could plan a bigger budget.', Mood.plain),
    'clicks_only' => ('${a['clicks']} clicks and ${m('spend')} spent, with no results. Check that the page matches what the ad promises.', Mood.warn),
    'tired' => ('People are clicking less: ${a['now']}% lately, down from ${a['before']}%. Try new words or a new picture.', Mood.warn),
    _ => null,
  };
}

class Campaign extends ConsumerWidget {
  const Campaign(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value;
    return Scaffold(appBar: AppBar(title: const Text('Campaign')), body: Showing<Rec>(of: _plan(id), again: () => ref.invalidate(_plan(id)), builder: (d) {
      final p = (d['plan'] as Map).cast<String, dynamic>(), platform = p['platform'] as String, seen = d['seen'] as Map?, t = seen?['totals'] as Map?, results = t?['results'] as num? ?? 0, spend = t?['spend'] as num? ?? 0;
      return [
        Panel(title: p['name'] as String, note: '${adPlaces[platform]}, ${(p['brands'] as Map?)?['name']}', action: Pill(adStatus[p['status']] ?? '', mood: moodOf(p['status'] as String)), children: [Fact('Budget', '${money(p['daily_budget_minor'] as num)} a day'), Fact('Runs', '${shortDay(p['from_day'] as String)} to ${shortDay(p['to_day'] as String)}'), Fact('Goal for cost', p['target_cost_minor'] == null ? null : '${money(p['target_cost_minor'] as num)} a result'), Fact('Opens', p['url'] as String?)]),
        for (final a in rows(seen?['advice'])) if (advice(a, platform) case final x?) Notice(x.$1, mood: x.$2, icon: Icons.insights),
        if (t != null) Panel(title: 'Results so far', note: 'Typed in by your team, not read from ${adPlaces[platform]}', children: [
          if ((t['days'] as num? ?? 0) == 0) Text('None entered yet.', style: context.quiet) else Figures([('Spent', money(spend), 'Over ${t['days']} days'), ('Results', number(results), results == 0 ? 'None yet' : '${money((spend / results).round())} each'), ('Clicks', number(t['clicks'] as num? ?? 0), 'Entered by hand'), ('Times shown', number(t['impressions'] as num? ?? 0), 'Entered by hand')]),
        ]),
        if (rows(d['entries']).isNotEmpty) Panel(title: 'What was entered', children: ruled([for (final e in rows(d['entries'])) Item(title: e['from_day'] == e['to_day'] ? shortDay(e['from_day'] as String) : '${shortDay(e['from_day'] as String)} to ${shortDay(e['to_day'] as String)}', sub: [money(e['amount_minor'] as num), if (e['clicks'] != null) '${number(e['clicks'] as num)} clicks', if (e['results'] != null) '${number(e['results'] as num)} results'].join(', '), strong: false)])),
        OutlinedButton(onPressed: () => openSite(context, '/app/${w!.slug}/modules/$platform/$id'), child: const Text('Add results or change it on the website')),
      ];
    }));
  }
}

final _calls = FutureProvider.autoDispose<Seen<List<dynamic>>>((ref) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider);
  return look(ref, 'calls', () => ref.watch(dbProvider).from('voice_calls').select('id, kind, direction, status, outcome, seconds, to_follow_up, created_at, brands(name)').eq('tenant_id', w.id).brand(b).order('created_at', ascending: false).limit(60));
});
String talkTime(num seconds) => seconds >= 60 ? '${seconds.round() ~/ 60} min ${seconds.round() % 60} s' : '${seconds.round()} s';
const _practice = 'These are practice calls made on the website. No phone company is connected, so no phone rang and nobody was called.';

class Calls extends ConsumerWidget {
  const Calls({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(appBar: AppBar(title: const Text('Call history')), body: Showing<List<dynamic>>(of: _calls, again: () => ref.invalidate(_calls), builder: (d) => [
    if (rows(d).isNotEmpty && rows(d).every((c) => c['kind'] == 'practice')) const Notice(_practice),
    if (rows(d).isEmpty) const Empty('No calls yet', 'Calls your phone assistant practises appear here.')
    else Panel(children: ruled([for (final c in rows(d)) Item(title: c['direction'] == 'in' ? 'Someone called' : 'The assistant called', sub: '${(c['brands'] as Map?)?['name']}, ${dateTime(c['created_at'])}, ${talkTime(c['seconds'] as num)}${(c['to_follow_up'] as List).isEmpty ? '' : '\nSomething to answer'}', end: Pill(c['status'] == 'live' ? 'On the call' : outcomes[c['outcome']] ?? '', mood: moodOf('${c['outcome']}')), onTap: () => context.push('/calls/${c['id']}'))])),
  ]));
}

final _call = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  return look(ref, 'call', () async {
    final r = await Future.wait<dynamic>([db.from('voice_calls').select('id, kind, direction, status, outcome, seconds, answers, to_follow_up, created_at, brands(name), leads(id, name)').eq('id', id).eq('tenant_id', w.id).maybeSingle(), db.from('voice_lines').select('id, who, body, created_at').eq('call_id', id).order('id', ascending: true).limit(300)]);
    if (r[0] == null) throw const FormatException('This call was removed.');
    return {'call': r[0], 'lines': r[1]};
  });
});

class Call extends ConsumerWidget {
  const Call(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(appBar: AppBar(title: const Text('Call')), body: Showing<Rec>(of: _call(id), again: () => ref.invalidate(_call(id)), builder: (d) {
    final c = (d['call'] as Map).cast<String, dynamic>(), lead = c['leads'] as Map?;
    return [
      if (c['kind'] == 'practice') const Notice(_practice),
      Panel(title: c['direction'] == 'in' ? 'Someone called' : 'The assistant called', note: '${(c['brands'] as Map?)?['name']}, ${dateTime(c['created_at'])}, about ${talkTime(c['seconds'] as num)}', action: Pill(c['status'] == 'live' ? 'On the call' : outcomes[c['outcome']] ?? '', mood: moodOf('${c['outcome']}')), children: [
        for (final a in rows(c['answers'])) Fact('${a['question']}', '${a['answer']}'),
        if (lead != null) Item(title: lead['name'] as String, sub: 'Open their lead', onTap: () => context.push('/leads/${lead['id']}')),
      ]),
      if ((c['to_follow_up'] as List).isNotEmpty) Panel(title: 'For your team to answer', children: [for (final x in c['to_follow_up'] as List) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text('• $x'))]),
      for (final l in rows(d['lines'])) Bubble(mine: l['who'] == 'assistant', who: l['who'] == 'assistant' ? 'Assistant' : 'Caller', text: l['body'] as String, when: clock(l['created_at'] as String)),
    ];
  }));
}

final _subscription = FutureProvider.autoDispose<Seen<Rec>>((ref) async {
  final w = await ref.watch(workspaceProvider.future);
  return look(ref, 'subscription', () async => {'subscription': w.can('billing.view') ? await ref.watch(dbProvider).from('subscriptions').select('status, current_period_end, trial_ends_at, cancel_at_period_end, plan:plan_versions!subscriptions_plan_version_id_fkey(plans!plan_versions_plan_id_fkey(name))').eq('tenant_id', w.id).maybeSingle() : null});
});

/// What the company has and has used. App stores have their own rules for selling, so nothing is sold or linked here.
class PlanAndUsage extends ConsumerWidget {
  const PlanAndUsage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(appBar: AppBar(title: const Text('Plan and usage')), body: Showing<Rec>(of: _subscription, again: () {
    ref.invalidate(workspaceProvider);
    ref.invalidate(_subscription);
  }, builder: (d) {
    final s = d['subscription'] as Map?, w = ref.watch(workspaceProvider).value, limited = [for (final e in w?.entitlements ?? const <Rec>[]) if (e['limit_type'] != 'boolean' && e['has_access'] == true) e], reset = limited.map((e) => e['resets_at']).whereType<String>().firstOrNull, modules = [for (final e in w?.entitlements ?? const <Rec>[]) if (e['category'] == 'module' && e['has_access'] == true && e['release_status'] != 'in_development') e['name'] as String];
    return [
      if (s != null) Panel(title: ((s['plan'] as Map?)?['plans'] as Map?)?['name'] as String? ?? 'Your plan', action: Pill(const {'active': 'Active', 'trialing': 'Trial', 'past_due': 'Payment due', 'suspended': 'Read-only', 'cancelled': 'Ended', 'expired': 'Ended'}[s['status']] ?? humanize('${s['status']}'), mood: const ['active', 'trialing'].contains(s['status']) ? Mood.good : Mood.warn), children: [
        Fact(s['cancel_at_period_end'] == true ? 'Ends' : s['status'] == 'trialing' ? 'Trial ends' : 'Paid until', date(s['status'] == 'trialing' ? s['trial_ends_at'] ?? s['current_period_end'] : s['current_period_end'])),
      ]),
      Panel(title: 'Used so far', note: reset == null ? null : 'Monthly amounts start again on ${date(reset)}.', children: [for (final e in limited) Use(e)]),
      if (modules.isNotEmpty) Panel(title: 'What’s included', children: [Text(modules.join('\n'))]),
      if (w?.member['is_owner'] != true) Text('The owner of ${w?.name ?? 'the company'} looks after the plan.', style: context.text.bodySmall),
    ];
  }));
}
