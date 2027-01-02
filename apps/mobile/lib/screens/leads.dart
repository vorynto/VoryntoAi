import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import 'home.dart';

const _page = 50;
typedef Filter = ({String q, String stage, int pages});
final _stages = FutureProvider<List<Rec>>((ref) async {
  final w = await ref.watch(workspaceProvider.future);
  return rows((await look<List<dynamic>>(ref, 'leads/stages/${w.slug}', () => ref.watch(dbProvider).from('lead_stages').select('id, name, kind').eq('tenant_id', w.id).order('sort_order', ascending: true))).value);
});
final _leads = FutureProvider.autoDispose.family<Seen<List<dynamic>>, Filter>((ref, f) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider), b = ref.watch(brandProvider);
  // Only characters a name, number or address can have, so a search can't change the question.
  final q = f.q.replaceAll(RegExp(r'[^\p{L}\p{M}\p{N}@.+ _-]', unicode: true), ' ').trim(), digits = q.replaceAll(RegExp(r'\D'), '').replaceFirst(RegExp('^0+'), '');
  return look(ref, f.q.isEmpty ? 'leads/${w.slug}/${b ?? 'all'}/${f.stage}' : 'search', () {
    var x = db.from('leads').select('id, name, phone, email, interest, source, assigned_to, follow_up_at, last_contact_at, created_at, lead_stages(name, kind), lead_scores(score)').eq('tenant_id', w.id).brand(b);
    if (f.stage == 'mine') x = x.eq('assigned_to', w.userId);
    if (f.stage == 'due') x = x.lte('follow_up_at', DateTime.now().toUtc().toIso8601String());
    if (!const ['', 'mine', 'due'].contains(f.stage)) x = x.eq('stage_id', f.stage);
    if (q.isNotEmpty) x = x.or(['name.ilike."%$q%"', 'email.ilike."%${q.toLowerCase()}%"', if (digits.length >= 4 && RegExp(r'^[\d+ .-]+$').hasMatch(q)) 'phone_key.like."%$digits%"'].join(','));
    return x.order(f.stage == 'due' ? 'follow_up_at' : 'created_at', ascending: f.stage == 'due').limit(_page * f.pages + 1);
  });
});
int? scoreOf(Rec l) => switch (l['lead_scores']) { final Map m => m['score'] as int?, [final Map m, ...] => m['score'] as int?, _ => null };

class Leads extends ConsumerStatefulWidget {
  const Leads({super.key});
  @override
  ConsumerState<Leads> createState() => _LeadsState();
}

class _LeadsState extends ConsumerState<Leads> {
  final q = TextEditingController();
  Filter f = (q: '', stage: '', pages: 1);
  @override
  void dispose() {
    q.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, stages = ref.watch(_stages).value ?? const [], people = ref.watch(peopleProvider).value ?? const [];
    if (w != null && !w.leads) return Scaffold(appBar: AppBar(title: const Text('Leads')), body: Padding(padding: const EdgeInsets.all(16), child: Empty('Leads aren’t open to you', w.has('crm') ? 'Your role doesn’t include leads. Ask an administrator if you need them.' : 'They aren’t part of your company’s plan.')));
    return Scaffold(
      appBar: AppBar(title: const Text('Leads'), actions: [if (w?.can('leads.edit') ?? false) IconButton(tooltip: 'New lead', onPressed: () => context.push('/leads/new'), icon: const Icon(Icons.person_add_alt))]),
      body: Column(children: [
        Padding(padding: const EdgeInsets.fromLTRB(16, 4, 16, 8), child: TextField(controller: q, textInputAction: TextInputAction.search, decoration: InputDecoration(prefixIcon: const Icon(Icons.search), labelText: 'Name, phone or email', suffixIcon: f.q.isEmpty ? null : IconButton(tooltip: 'Clear', icon: const Icon(Icons.close), onPressed: () => setState(() {
          q.clear();
          f = (q: '', stage: f.stage, pages: 1);
        }))), onSubmitted: (v) => setState(() => f = (q: v.length > 80 ? v.substring(0, 80) : v, stage: f.stage, pages: 1)))),
        Padding(padding: const EdgeInsets.only(left: 16), child: Views(f.stage, {'': 'All', if (w?.can('leads.view_all') ?? false) 'mine': 'Mine', 'due': 'Follow up now', for (final s in stages) s['id'] as String: s['name'] as String}, (v) => setState(() => f = (q: f.q, stage: v, pages: 1)))),
        Expanded(child: Showing<List<dynamic>>(of: _leads(f), again: () => ref.invalidate(_leads(f)), builder: (d) {
          final list = rows(d), shown = list.take(_page * f.pages);
          if (list.isEmpty) return [Empty(f.q.isEmpty && f.stage.isEmpty ? 'No leads yet' : 'Nothing here', f.q.isEmpty && f.stage.isEmpty ? 'People who enquire, and people you add, appear here.' : 'No leads match this.')];
          return [
            Panel(children: ruled([for (final l in shown) _row(context, l, people)])),
            if (list.length > shown.length) OutlinedButton(onPressed: () => setState(() => f = (q: f.q, stage: f.stage, pages: f.pages + 1)), child: const Text('Show more')),
          ];
        })),
      ]),
    );
  }

  Widget _row(BuildContext context, Rec l, List<Person> people) {
    final follow = l['follow_up_at'] as String?, stage = (l['lead_stages'] as Map?) ?? const {}, score = scoreOf(l), late = follow != null && at(follow).isBefore(DateTime.now());
    return Item(title: l['name'] as String, late: late, sub: [(l['interest'] as String?)?.nonEmpty ?? sources[l['source']], follow != null ? 'Follow up ${dateTime(follow)}' : stage['kind'] == 'open' && l['last_contact_at'] == null ? 'Not contacted yet' : people.isEmpty ? null : people.nameOf(l['assigned_to'])].whereType<String>().join('\n'), onTap: () => context.push('/leads/${l['id']}'), end: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [Pill(stage['name'] as String? ?? '', mood: moodOf(stage['kind'] as String? ?? '')), if (score != null) Padding(padding: const EdgeInsets.only(top: 5), child: Text('${heat(score)} $score', style: context.text.bodySmall))]));
  }
}

final _lead = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  return look(ref, 'lead/$id', () async {
    final r = await Future.wait<dynamic>([
      db.from('leads').select('*, brands(name), lead_stages(name, kind), lead_scores(score)').eq('id', id).eq('tenant_id', w.id).maybeSingle(),
      db.from('lead_activities').select('id, kind, body, meta, actor_user_id, created_at').eq('lead_id', id).order('id', ascending: false).limit(60),
      db.from('tasks').select('id, title, due_day, status').eq('lead_id', id).eq('tenant_id', w.id).neq('status', 'done').order('due_day', ascending: true).limit(20),
    ]);
    if (r[0] == null) throw const FormatException('This lead was removed, or is no longer yours.');
    return {'lead': r[0], 'history': r[1], 'tasks': r[2]};
  });
});

class Lead extends ConsumerWidget {
  const Lead(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value, people = ref.watch(peopleProvider).value ?? const <Person>[], stages = ref.watch(_stages).value ?? const <Rec>[], db = ref.read(dbProvider);
    void again() {
      ref.invalidate(_lead(id));
      ref.invalidate(_leads);
      ref.invalidate(homeProvider);
    }

    Future<void> call(String fn, Map<String, dynamic> p) async {
      await db.rpc<dynamic>(fn, params: {'p_lead': id, ...p});
      again();
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Lead')),
      body: Showing<Rec>(of: _lead(id), again: again, builder: (d) {
        final l = (d['lead'] as Map).cast<String, dynamic>(), stage = (l['lead_stages'] as Map?) ?? const {}, edit = w?.can('leads.edit') ?? false, manage = w?.can('leads.manage') ?? false, no = l['consent'] == 'declined', key = l['phone_key'] as String?, mail = l['email'] as String? ?? '', follow = l['follow_up_at'] as String?, open_ = stage['kind'] == 'open', score = scoreOf(l);
        return [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: Text(l['name'] as String, style: context.text.headlineMedium)), const SizedBox(width: 10), Pill(stage['name'] as String? ?? '', mood: moodOf(stage['kind'] as String? ?? ''))]),
          Padding(padding: const EdgeInsets.only(top: 4, bottom: 16), child: Text([l['interest'], (l['brands'] as Map?)?['name']].where((x) => x != null && x != '').join(', '), style: context.quiet)),
          if (no) const Notice('This person asked not to be contacted.', mood: Mood.warn),
          if (!no && (key != null || mail.isNotEmpty)) Padding(padding: const EdgeInsets.only(bottom: 14), child: Wrap(spacing: 8, runSpacing: 8, children: [
            if (key != null) FilledButton.icon(onPressed: () => open(context, 'tel:+$key'), icon: const Icon(Icons.call, size: 19), label: const Text('Call')),
            if (key != null) OutlinedButton.icon(onPressed: () => open(context, 'https://wa.me/$key'), icon: const Icon(Icons.chat_bubble_outline, size: 19), label: const Text('WhatsApp')),
            if (mail.isNotEmpty) OutlinedButton.icon(onPressed: () => open(context, 'mailto:$mail'), icon: const Icon(Icons.mail_outline, size: 19), label: const Text('Email')),
          ])),
          Panel(title: 'Next follow-up', children: [
            Text(follow == null ? (open_ ? 'Nothing planned.' : 'This lead is closed.') : dateTime(follow), style: follow != null && at(follow).isBefore(DateTime.now()) ? TextStyle(color: context.tone.warn, fontWeight: FontWeight.w600) : null),
            if ((l['follow_up_note'] as String? ?? '').isNotEmpty) Text(l['follow_up_note'] as String, style: context.quiet),
            if (edit) Padding(padding: const EdgeInsets.only(top: 12), child: Wrap(spacing: 8, runSpacing: 8, children: [
              FilledButton(onPressed: () => sheet<void>(context, 'What happened?', _Log(follow: follow != null, save: (k, b, done) => call('log_lead_activity', {'p_kind': k, 'p_body': b, 'p_done': done}))), child: const Text('Add what happened')),
              if (open_) OutlinedButton(onPressed: () => sheet<void>(context, 'Plan a follow-up', _Follow(save: (t, n) => call('set_lead_follow_up', {'p_at': t, 'p_note': n}))), child: Text(follow == null ? 'Plan a follow-up' : 'Change it')),
              if (follow != null) Act('Remove', () => call('set_lead_follow_up', {'p_at': null, 'p_note': ''}), kind: Kind.quiet, done: 'Follow-up removed.'),
            ])),
          ]),
          Panel(title: 'Details', children: [
            Fact('Phone', l['phone'] as String?), Fact('Email', mail), Fact('City', l['city'] as String?),
            Fact('Value', l['value_minor'] == null ? null : money(l['value_minor'] as num)),
            Fact('Came from', sources[l['source']] ?? l['source'] as String?),
            Fact('Campaign', [l['campaign'], l['ad_set'], l['ad']].where((x) => x != null && x != '').join(' / ')),
            Fact('Consent', consents[l['consent']]), Fact('Arrived', dateTime(l['created_at'])), Fact('Owner', people.nameOf(l['assigned_to'])),
            Fact('Score', score == null ? null : '$score of 100, ${heat(score).toLowerCase()}'), Fact('Reason lost', l['lost_reason'] as String?),
            if (edit) Wrap(spacing: 8, children: [
              OutlinedButton(onPressed: () => sheet<void>(context, 'Move to another stage', _Move(stages: stages, now: l['stage_id'] as String, save: (s, r) => call('move_lead', {'p_stage': s, 'p_reason': r}))), child: const Text('Change stage')),
              TextButton(onPressed: () => context.push('/leads/$id/edit', extra: l), child: const Text('Edit')),
              if (manage) TextButton(onPressed: () => sheet<void>(context, 'Who follows up?', _Give(people: people, now: l['assigned_to'] as String?, save: (u) => call('assign_lead', {'p_user': u}))), child: const Text('Change owner'))
              else if (l['assigned_to'] == null) Act('Take this lead', () => call('assign_lead', {'p_user': w!.userId}), kind: Kind.quiet, done: 'It’s yours now.'),
            ]),
          ]),
          if (rows(d['tasks']).isNotEmpty || edit && (w?.can('tasks.edit') ?? false)) Panel(title: 'Tasks', action: edit && (w?.can('tasks.edit') ?? false) ? TextButton(onPressed: () => context.push('/tasks/new?lead=$id&brand=${l['brand_id']}'), child: const Text('Add')) : null, children: rows(d['tasks']).isEmpty ? [Text('No open tasks for this lead.', style: context.quiet)] : ruled([for (final t in rows(d['tasks'])) Item(title: t['title'] as String, sub: due(t['due_day'] as String?)?.text, late: due(t['due_day'] as String?)?.late ?? false, onTap: () => context.push('/tasks/${t['id']}'))])),
          Panel(title: 'History', children: ruled([for (final a in rows(d['history'])) Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(happened(a, people), style: context.text.titleMedium), if ((a['body'] as String? ?? '').isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: Text(a['body'] as String)), Text([dateTime(a['created_at']), if (a['actor_user_id'] != null) people.nameOf(a['actor_user_id']) else if ((a['meta'] as Map?)?['automation'] != null) 'by the automation “${(a['meta'] as Map)['automation']}”'].join(', '), style: context.text.bodySmall)]))])),
        ];
      }),
    );
  }
}

/// A line of a lead's history in words, as on the website.
String happened(Rec a, List<Person> people) {
  final m = (a['meta'] as Map?)?.cast<String, dynamic>() ?? const <String, dynamic>{};
  String t(String k) => '${m[k] ?? ''}';
  return switch (a['kind']) {
    'created' => '${m['imported'] == true ? 'Imported' : m['through'] != null ? 'Arrived through “${t('through')}”' : m['booking'] == true ? 'Arrived through the booking page “${t('form')}”' : m['form'] != null ? 'Sent the form “${t('form')}”' : 'Added. Came from: ${sources[m['source']] ?? t('source')}'}${m['rule'] == null ? '' : '. Shared by the rule “${t('rule')}”'}',
    'enquiry' => m['source'] == 'whatsapp' ? 'Wrote on WhatsApp' : '${m['booking'] == true ? 'Booked' : 'Enquired'} again through “${t('form')}”',
    'stage' => 'Moved from ${t('from')} to ${t('to')}',
    'assigned' => m['to'] == null ? 'Owner removed' : 'Given to ${people.nameOf(m['to'])}',
    'follow_up' => m['at'] == null ? 'Removed the follow-up' : 'Planned a follow-up for ${dateTime(m['at'])}',
    'consent' => 'Consent changed to “${consents[m['to']] ?? t('to')}”',
    'edited' => 'Details changed',
    'note' => 'Note',
    'meeting' when m['event'] != null => 'Came to “${t('title')}” on ${dateTime(m['at'])}',
    'appointment' => switch (m['event']) {
      'moved' => '${m['by'] == 'customer' ? 'They moved' : 'Moved'} “${t('title')}” to ${dateTime(m['at'])}',
      'given' => 'Gave “${t('title')}” to a colleague',
      'missed' => 'Didn’t come to “${t('title')}” on ${dateTime(m['at'])}',
      'cancelled' => '${m['by'] == 'customer' ? 'They cancelled' : 'Cancelled'} “${t('title')}” on ${dateTime(m['at'])}',
      _ => '${m['by'] == 'customer' ? 'They booked' : 'Booked'} “${t('title')}” for ${dateTime(m['at'])}',
    },
    final k => contacts[k] ?? humanize('$k'),
  };
}

class _Log extends StatefulWidget {
  const _Log({required this.follow, required this.save});
  final bool follow;
  final Future<void> Function(String kind, String body, bool done) save;
  @override
  State<_Log> createState() => _LogState();
}

class _LogState extends State<_Log> {
  final body = TextEditingController();
  String kind = 'call';
  late bool done = widget.follow;
  @override
  void dispose() {
    body.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    Pick('What happened', kind, contacts, (v) => setState(() => kind = v!)),
    Write('Notes', body, lines: 3, max: 2000),
    if (widget.follow) CheckboxListTile(contentPadding: EdgeInsets.zero, controlAffinity: ListTileControlAffinity.leading, title: const Text('This was the planned follow-up'), value: done, onChanged: (v) => setState(() => done = v!)),
    Act('Add to history', () async {
      await widget.save(kind, body.text.trim(), done);
      if (context.mounted) Navigator.pop(context);
    }),
  ]);
}

class _Follow extends StatefulWidget {
  const _Follow({required this.save});
  final Future<void> Function(String at, String note) save;
  @override
  State<_Follow> createState() => _FollowState();
}

class _FollowState extends State<_Follow> {
  final note = TextEditingController();
  DateTime? when;
  @override
  void dispose() {
    note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    OutlinedButton.icon(onPressed: () async {
      final t = await pickTime(context, from: when);
      if (t != null) setState(() => when = t);
    }, icon: const Icon(Icons.schedule, size: 19), label: Text(when == null ? 'Choose date and time' : dateTime(fromIndia(when!)))),
    const SizedBox(height: 14),
    Write('What to do', note, max: 300),
    Act('Plan it', () async {
      if (when == null) throw const FormatException('Choose a date and time.');
      await widget.save(fromIndia(when!), note.text.trim());
      if (context.mounted) Navigator.pop(context);
    }),
  ]);
}

class _Move extends StatefulWidget {
  const _Move({required this.stages, required this.now, required this.save});
  final List<Rec> stages;
  final String now;
  final Future<void> Function(String stage, String reason) save;
  @override
  State<_Move> createState() => _MoveState();
}

class _MoveState extends State<_Move> {
  final reason = TextEditingController();
  late String stage = widget.now;
  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    Pick('Stage', stage, {for (final s in widget.stages) s['id'] as String: s['name'] as String}, (v) => setState(() => stage = v!)),
    if (widget.stages.any((s) => s['id'] == stage && s['kind'] == 'lost')) Write('Why was it lost?', reason, max: 300),
    Act('Move', () async {
      await widget.save(stage, reason.text.trim());
      if (context.mounted) Navigator.pop(context);
    }),
  ]);
}

class _Give extends StatefulWidget {
  const _Give({required this.people, required this.now, required this.save});
  final List<Person> people;
  final String? now;
  final Future<void> Function(String? user) save;
  @override
  State<_Give> createState() => _GiveState();
}

class _GiveState extends State<_Give> {
  late String? who = widget.now;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
    Pick('Owner', who, {for (final p in widget.people.where((p) => p.leads)) p.id: p.name}, (v) => setState(() => who = v), none: 'Nobody'),
    Act('Save', () async {
      await widget.save(who);
      if (context.mounted) Navigator.pop(context);
    }),
  ]);
}

/// Adds a lead, or changes one.
class LeadForm extends ConsumerStatefulWidget {
  const LeadForm({super.key, this.lead});
  final Rec? lead;
  @override
  ConsumerState<LeadForm> createState() => _LeadFormState();
}

class _LeadFormState extends ConsumerState<LeadForm> {
  static const names = {'name': 'Name', 'phone': 'Phone', 'email': 'Email', 'city': 'City', 'interest': 'Interested in', 'value': 'Value in rupees'};
  late final Rec v = widget.lead ?? const {};
  late final box = {for (final k in names.keys) k: TextEditingController(text: k == 'value' ? switch (v['value_minor']) { final num n => n % 100 == 0 ? '${n ~/ 100}' : (n / 100).toStringAsFixed(2), _ => '' } : v[k] as String? ?? '')};
  final note = TextEditingController();
  late String source = v['source'] as String? ?? 'phone', consent = v['consent'] as String? ?? 'unknown';
  String? brand, owner;
  @override
  void dispose() {
    for (final c in [...box.values, note]) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, people = ref.watch(peopleProvider).value ?? const <Person>[], edit = widget.lead != null;
    brand ??= ref.read(brandProvider) ?? (w?.brands.length == 1 ? w!.brands.first['id'] as String : null);
    return Scaffold(
      appBar: AppBar(title: Text(edit ? 'Edit lead' : 'New lead')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 28), children: [
        if (!edit && (w?.brands.length ?? 0) != 1) Pick('Brand', brand, {for (final b in w?.brands ?? const <Rec>[]) b['id'] as String: b['name'] as String}, (x) => setState(() => brand = x)),
        for (final e in names.entries) Write(e.value, box[e.key]!, max: 200, type: switch (e.key) { 'phone' => TextInputType.phone, 'email' => TextInputType.emailAddress, 'value' => const TextInputType.numberWithOptions(decimal: true), _ => null }),
        Pick('Came from', source, {for (final e in sources.entries) if (e.key != 'form' || source == 'form') e.key: e.value}, (x) => setState(() => source = x!)),
        Pick('May we contact them?', consent, consents, (x) => setState(() => consent = x!)),
        if (!edit) Write('Note', note, lines: 2, max: 2000),
        if (!edit && (w?.can('leads.manage') ?? false)) Pick('Who follows up', owner, {for (final p in people.where((p) => p.leads)) p.id: p.name}, (x) => setState(() => owner = x), none: 'Nobody yet'),
        Act(edit ? 'Save' : 'Add lead', () async {
          final lead = {for (final k in names.keys) if (k != 'value') k: box[k]!.text.trim(), 'value_minor': toPaise(box['value']!.text), if (edit) for (final k in ['campaign', 'ad_set', 'ad']) k: v[k] ?? ''}, db = ref.read(dbProvider);
          if (edit) {
            await db.rpc<dynamic>('update_lead', params: {'p_lead': v['id'], 'p_version': v['version'], 'p_fields': lead, 'p_source': source, 'p_consent': consent});
            ref.invalidate(_lead(v['id'] as String));
            ref.invalidate(_leads);
            if (context.mounted) context.pop();
          } else {
            if (brand == null) throw const FormatException('Choose a brand.');
            final r = await db.rpc<dynamic>('create_lead', params: {'p_tenant': w!.id, 'p_brand': brand, 'p_lead': lead, 'p_source': source, 'p_consent': consent, 'p_note': note.text.trim(), 'p_assign_to': owner}) as Map;
            ref.invalidate(_leads);
            if (!context.mounted) return;
            context.pushReplacement('/leads/${r['id']}');
            if (r['existing'] == true) say(context, 'This person was already a lead, so we opened theirs. Nothing you typed was saved.');
          }
        }),
      ]),
    );
  }
}
