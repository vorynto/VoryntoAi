import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import 'home.dart';

const _kinds = {'post': 'Social post', 'video': 'Video', 'email': 'Email', 'meta_ad': 'Meta ad', 'google_ad': 'Google ad', 'design': 'Poster'};
bool _isAd(Object? k) => k == 'meta_ad' || k == 'google_ad';
final _channels = FutureProvider<Map<String, String>>((ref) async => {for (final c in rows(await ref.watch(dbProvider).from('social_channels').select('key, name'))) c['key'] as String: c['name'] as String});
final _waiting = FutureProvider.autoDispose<Seen<Rec>>((ref) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider), b = ref.watch(brandProvider);
  return look(ref, 'approvals', () async {
    const fields = 'id, entity_type, entity_id, version_id, title, note, status, requested_at, decided_at, decision_note, sent_by_autopilot, decided_by_autopilot, brands(name), requester:profiles!approvals_requested_by_fkey(full_name), decider:profiles!approvals_decided_by_fkey(full_name)';
    final r = await Future.wait([
      db.from('approvals').select(fields).eq('tenant_id', w.id).brand(b).eq('status', 'pending').order('requested_at', ascending: true).limit(50),
      db.from('approvals').select(fields).eq('tenant_id', w.id).brand(b).neq('status', 'pending').order('decided_at', ascending: false).limit(15),
    ]);
    List<Object> ids(bool Function(Object?) kind, [String k = 'entity_id']) => [for (final a in r[0]) if (kind(a['entity_type']) && a[k] != null) a[k] as Object];
    Future<List<Rec>> of(List<Object> ids, String table, String fields) async => ids.isEmpty ? const [] : rows(await db.from(table).select(fields).inFilter('id', ids));
    final more = await Future.wait([
      of(ids((k) => k == 'post'), 'social_posts', 'id, scheduled_at'),
      of(ids((k) => k == 'post', 'version_id'), 'social_post_versions', 'id, captions, design_version_id, asset_id'),
      of(ids(_isAd), 'ad_plans', 'id, daily_budget_minor, from_day, to_day, url, details, content, designs(approved_version_id)'),
      of(ids((k) => k == 'email'), 'emails', 'id, subject, audience'),
    ]);
    Map<String, Rec> by(List<Rec> l) => {for (final x in l) x['id'] as String: x};
    final posts = by(more[0]), versions = by(more[1]), ads = by(more[2]), mails = by(more[3]);
    return {'waiting': [for (final a in r[0]) {...a, 'post': posts[a['entity_id']], 'version': versions[a['version_id']], 'ad': ads[a['entity_id']], 'mail': mails[a['entity_id']]}], 'done': r[1]};
  });
});

String? pictureOf(Rec a) {
  String big(Object v) => '/designs/preview/$v?size=large';
  final v = a['version'] as Map?, plan = a['ad'] as Map?;
  return switch (a['entity_type']) {
    'design' => big(a['version_id'] as Object),
    'video' => '/videos/${a['entity_id']}/file/${a['version_id']}?cover=1',
    'post' => v?['design_version_id'] != null ? big(v!['design_version_id'] as Object) : v?['asset_id'] != null ? '/assets/${v!['asset_id']}?small' : null,
    _ => (plan?['designs'] as Map?)?['approved_version_id'] != null ? big((plan!['designs'] as Map)['approved_version_id'] as Object) : null,
  };
}

/// Videos play in the phone's own player, from an address that works for an hour.
Future<void> watch(BuildContext context, Dio web, String video, String file) async {
  final r = await web.get<void>('/videos/$video/file/$file', options: Options(followRedirects: false, validateStatus: (s) => s != null && s < 400)), to = r.headers.value('location');
  if (to == null) throw const FormatException('The video couldn’t be opened. Try again in a moment.');
  if (context.mounted) await open(context, to);
}

class Approvals extends ConsumerWidget {
  const Approvals({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value;
    return Scaffold(
      appBar: AppBar(title: const Text('Approvals'), actions: [if (w?.social ?? false) TextButton(onPressed: () => context.push('/posts'), child: const Text('All posts'))]),
      body: w != null && !w.approvals ? const Padding(padding: EdgeInsets.all(16), child: Empty('Approvals aren’t open to you', 'Ask an administrator if you need them.')) : Showing<Rec>(of: _waiting, again: () => ref.invalidate(_waiting), builder: (d) {
        final list = rows(d['waiting']), done = rows(d['done']);
        return [
          if (list.isEmpty) const Panel(children: [Empty('Nothing is waiting', 'Posters, videos, posts, ads and emails sent for approval appear here.')]),
          for (final a in list) _Ask(a, key: ValueKey(a['id'])),
          if (done.isNotEmpty) Panel(title: 'Recent decisions', children: ruled([for (final a in done) Item(title: a['title'] as String, sub: ['${a['decided_by_autopilot'] == true ? 'Autopilot' : (a['decider'] as Map?)?['full_name'] ?? ''}, ${dateTime(a['decided_at'])}', if ((a['decision_note'] as String? ?? '').isNotEmpty) a['decision_note']].join('\n'), end: Pill(postStatus[a['status']] ?? humanize(a['status'] as String), mood: moodOf(a['status'] as String)))])),
        ];
      }),
    );
  }
}

class _Ask extends ConsumerStatefulWidget {
  const _Ask(this.a, {super.key});
  final Rec a;
  @override
  ConsumerState<_Ask> createState() => _AskState();
}

class _AskState extends ConsumerState<_Ask> {
  final note = TextEditingController();
  @override
  void dispose() {
    note.dispose();
    super.dispose();
  }

  Future<void> decide(bool yes) async {
    final n = note.text.trim();
    if (!yes && n.length < 3) throw const FormatException('Say what should change, so they know what to do.');
    await ref.read(dbProvider).rpc<dynamic>('decide_approval', params: {'p_approval': widget.a['id'], 'p_approve': yes, 'p_note': n});
    if (mounted) say(context, yes ? 'Approved.' : 'Sent back with your note.');
    ref.invalidate(_waiting);
    ref.invalidate(homeProvider);
  }

  @override
  Widget build(BuildContext context) {
    final a = widget.a, w = ref.watch(workspaceProvider).value, kind = a['entity_type'] as String, picture = pictureOf(a), channels = ref.watch(_channels).value ?? const {};
    final ad = a['ad'] as Map?, mail = a['mail'] as Map?, when = (a['post'] as Map?)?['scheduled_at'], captions = (a['version'] as Map?)?['captions'] as Map? ?? const {}, content = ad?['content'] as Map? ?? const {};
    final may = (w?.can('approvals.decide') ?? false) && (!_isAd(kind) || w!.can('ad_budgets.manage'));
    return Panel(title: a['title'] as String, note: '${_kinds[kind] ?? 'Item'} for ${(a['brands'] as Map?)?['name'] ?? 'your company'}${when == null ? '' : ', to go out ${dateTime(when)}'}. Sent by ${a['sent_by_autopilot'] == true ? 'autopilot' : (a['requester'] as Map?)?['full_name'] ?? 'a teammate'}, ${dateTime(a['requested_at'])}.', children: [
      if (picture != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Picture(picture, '${_kinds[kind]}: ${a['title']}')),
      if (kind == 'video') Act('Watch the video', () => watch(context, ref.read(webProvider), a['entity_id'] as String, a['version_id'] as String), kind: Kind.second, icon: Icons.play_arrow),
      if ((a['note'] as String? ?? '').isNotEmpty) Notice(a['note'] as String, icon: Icons.chat_bubble_outline),
      if (mail != null) ...[Fact('Subject', mail['subject'] as String?), Fact('To', (mail['audience'] as String?)?.nonEmpty ?? 'Everyone who agreed'), TextButton(onPressed: () => openSite(context, '/app/${w!.slug}/modules/email/${a['entity_id']}'), child: const Text('Read it on the website'))],
      if (ad != null) ...[
        Fact('Spends', '${money(ad['daily_budget_minor'] as num)} a day, ${shortDay(ad['from_day'] as String)} to ${shortDay(ad['to_day'] as String)}'),
        Fact('At most', money((ad['daily_budget_minor'] as num) * (DateTime.parse('${ad['to_day']}T00:00:00Z').difference(DateTime.parse('${ad['from_day']}T00:00:00Z')).inDays + 1))),
        Fact('Shown in', ((ad['details'] as Map?)?['places'] as String?)?.nonEmpty ?? 'No particular place'), Fact('Opens', ad['url'] as String?),
        for (final (k, name) in const [('headlines', 'Headlines'), ('texts', 'Words'), ('keywords', 'Searches'), ('negatives', 'Not for')]) Fact(name, (content[k] as List?)?.join('\n')),
      ],
      for (final c in captions.entries) Padding(padding: const EdgeInsets.only(bottom: 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(channels[c.key] ?? humanize('${c.key}'), style: context.text.titleMedium), const SizedBox(height: 3), SelectableText('${c.value}'.isEmpty ? 'No caption' : '${c.value}')])),
      if (!may) Text('Waiting for someone who can approve.', style: context.quiet) else ...[
        Write('Note', note, lines: 2, max: 1000, hint: 'Needed if you’re asking for changes.'),
        Wrap(spacing: 8, runSpacing: 8, children: [Act('Approve', () => decide(true), icon: Icons.check), Act('Ask for changes', () => decide(false), kind: Kind.second)]),
      ],
    ]);
  }
}

final _posts = FutureProvider.autoDispose.family<Seen<List<dynamic>>, String>((ref, view) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider);
  return look(ref, 'posts', () {
    var x = ref.watch(dbProvider).from('social_posts').select('id, title, status, scheduled_at, brands(name)').eq('tenant_id', w.id).brand(b);
    x = switch (view) { 'due' => x.eq('status', 'approved').lte('scheduled_at', DateTime.now().toUtc().toIso8601String()), 'next' => x.eq('status', 'approved').gt('scheduled_at', DateTime.now().toUtc().toIso8601String()), 'posted' => x.eq('status', 'posted'), _ => x.inFilter('status', const ['generating', 'draft', 'in_review', 'changes_requested', 'failed']) };
    return x.order('scheduled_at', ascending: view != 'posted', nullsFirst: false).limit(100);
  });
});

class Posts extends ConsumerStatefulWidget {
  const Posts({super.key});
  @override
  ConsumerState<Posts> createState() => _PostsState();
}

class _PostsState extends ConsumerState<Posts> {
  String view = 'next';
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Social posts')),
    body: Column(children: [
      Padding(padding: const EdgeInsets.only(left: 16), child: Views(view, const {'next': 'Coming up', 'due': 'Ready to post', 'open': 'Being prepared', 'posted': 'Posted'}, (v) => setState(() => view = v))),
      Expanded(child: Showing<List<dynamic>>(of: _posts(view), again: () => ref.invalidate(_posts(view)), builder: (d) => rows(d).isEmpty ? const [Empty('Nothing here', 'Posts are written on the website, and appear here.')] : [Panel(children: ruled([for (final p in rows(d)) Item(title: p['title'] as String, sub: [(p['brands'] as Map?)?['name'], p['scheduled_at'] == null ? 'No date yet' : dateTime(p['scheduled_at'])].join(', '), end: Pill(postStatus[p['status']] ?? '', mood: moodOf(p['status'] as String)), onTap: () => context.push('/posts/${p['id']}'))]))])),
    ]),
  );
}

final _post = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  return look(ref, 'post', () async {
    final r = await Future.wait<dynamic>([
      db.from('social_posts').select('id, title, status, scheduled_at, current_version_id, brands(name)').eq('id', id).eq('tenant_id', w.id).maybeSingle(),
      db.from('social_post_versions').select('id, captions, design_version_id, asset_id').eq('post_id', id).order('number', ascending: false).limit(20),
    ]);
    if (r[0] == null) throw const FormatException('This post was removed.');
    return {'post': r[0], 'version': rows(r[1]).where((v) => v['id'] == (r[0] as Map)['current_version_id']).firstOrNull};
  });
});

class Post extends ConsumerWidget {
  const Post(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value, channels = ref.watch(_channels).value ?? const {};
    return Scaffold(appBar: AppBar(title: const Text('Post')), body: Showing<Rec>(of: _post(id), again: () => ref.invalidate(_post(id)), builder: (d) {
      final p = (d['post'] as Map).cast<String, dynamic>(), v = d['version'] as Map?, picture = pictureOf({'entity_type': 'post', 'version': v}), captions = v?['captions'] as Map? ?? const {};
      return [
        Panel(title: p['title'] as String, note: [(p['brands'] as Map?)?['name'], p['scheduled_at'] == null ? 'No date yet' : dateTime(p['scheduled_at'])].join(', '), action: Pill(postStatus[p['status']] ?? '', mood: moodOf(p['status'] as String)), children: [if (picture != null) Picture(picture, 'Picture for ${p['title']}')]),
        for (final c in captions.entries) Panel(title: channels[c.key] ?? humanize('${c.key}'), children: [SelectableText('${c.value}'.isEmpty ? 'No caption' : '${c.value}')]),
        OutlinedButton(onPressed: () => openSite(context, '/app/${w!.slug}/modules/social/$id'), child: const Text('Change or publish it on the website')),
      ];
    }));
  }
}
