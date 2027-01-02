import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:uuid/uuid.dart';

import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';

final _commands = FutureProvider.autoDispose<Seen<List<dynamic>>>((ref) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider);
  return look(ref, 'commands', () => ref.watch(dbProvider).from('commands').select('id, request, status, created_at, brands(name)').eq('tenant_id', w.id).brand(b).order('created_at', ascending: false).limit(40));
});

class Commands extends ConsumerStatefulWidget {
  const Commands({super.key});
  @override
  ConsumerState<Commands> createState() => _CommandsState();
}

class _CommandsState extends ConsumerState<Commands> {
  final words = TextEditingController();
  String key = const Uuid().v4();
  String? brand;
  @override
  void dispose() {
    words.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, b = brand ?? ref.watch(brandProvider) ?? (w?.brands.length == 1 ? w!.brands.first['id'] as String : null);
    return Scaffold(appBar: AppBar(title: const Text('AI Command Center')), body: Showing<List<dynamic>>(of: _commands, again: () => ref.invalidate(_commands), builder: (d) => [
      Panel(title: 'What should we work on?', note: 'Describe the work in plain words. You see the plan first, and nothing starts until you approve it.', children: [
        if ((w?.brands.length ?? 0) != 1) Pick('Brand', b, {for (final x in w?.brands ?? const <Rec>[]) x['id'] as String: x['name'] as String}, (v) => setState(() => brand = v)),
        Write('Your request', words, lines: 3, max: 2000),
        Act('Make a plan', () async {
          if (b == null) throw const FormatException('Choose a brand.');
          if (words.text.trim().length < 5) throw const FormatException('Say what you need in a few more words.');
          final id = await ref.read(dbProvider).rpc<dynamic>('request_command', params: {'p_tenant': w!.id, 'p_brand': b, 'p_request': words.text.trim(), 'p_idempotency_key': key});
          key = const Uuid().v4();
          words.clear();
          ref.invalidate(_commands);
          if (context.mounted) await context.push('/command/$id');
        }, icon: Icons.auto_awesome_outlined),
      ]),
      if (rows(d).isNotEmpty) Panel(title: 'Earlier requests', children: ruled([for (final c in rows(d)) Item(title: c['request'] as String, sub: '${(c['brands'] as Map?)?['name'] ?? ''}, ${dateTime(c['created_at'])}', strong: false, end: Pill(commandStatus[c['status']] ?? '', mood: moodOf(c['status'] as String)), onTap: () => context.push('/command/${c['id']}'))])),
    ]));
  }
}

final _command = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  final got = await look(ref, 'command', () async {
    final r = await Future.wait<dynamic>([
      db.from('commands').select('id, request, reply, status, version, made_with, created_at, brands(name)').eq('id', id).eq('tenant_id', w.id).maybeSingle(),
      db.from('command_steps').select('id, kind, title, details, status, result_id, error').eq('command_id', id).order('position', ascending: true),
    ]);
    if (r[0] == null) throw const FormatException('This plan was removed.');
    return {'command': r[0], 'steps': r[1]};
  });
  // The plan is being made by the worker, so look again shortly.
  if ((got.value['command'] as Map)['status'] == 'planning') {
    final t = Timer(const Duration(seconds: 3), ref.invalidateSelf);
    ref.onDispose(t.cancel);
  }
  return got;
});

/// What a step would do, in a few lines.
String stepWords(Rec s) {
  final d = (s['details'] as Map?) ?? const {}, b = (d['brief'] as Map?) ?? const {};
  return switch (s['kind']) {
    'task' => [if (d['due'] != null) 'Due ${dayName(d['due'] as String)}', d['details']],
    'calendar' => [if (d['from'] != null) dayName(d['from'] as String), d['notes']],
    'site_check' => const <Object?>[],
    _ => [b['message'], if (s['kind'] == 'post') d['at'] == null ? 'No date yet' : dateTime(d['at']), b['offer'], b['when'], b['where']],
  }.where((x) => x != null && x != '').join('\n');
}

class Command extends ConsumerWidget {
  const Command(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value;
    Future<void> call(String fn, Map<String, dynamic> p) async {
      try {
        await ref.read(dbProvider).rpc<dynamic>(fn, params: p);
      } finally {
        ref.invalidate(_command(id));
        ref.invalidate(_commands);
      }
    }

    return Scaffold(appBar: AppBar(title: const Text('Plan')), body: Showing<Rec>(of: _command(id), again: () => ref.invalidate(_command(id)), builder: (d) {
      final c = (d['command'] as Map).cast<String, dynamic>(), steps = rows(d['steps']), waiting = steps.where((s) => s['status'] == 'proposed').toList(), open = c['status'] == 'ready' && (w?.command ?? false);
      // A poster or post with nothing to say has to be finished on the website first.
      final short = waiting.any((s) => const ['poster', 'post'].contains(s['kind']) && (((s['details'] as Map?)?['brief'] as Map?)?['message'] as String? ?? '').length < 5);
      return [
        Panel(title: 'Your request', action: Pill(commandStatus[c['status']] ?? '', mood: moodOf(c['status'] as String)), children: [SelectableText(c['request'] as String), const SizedBox(height: 6), Text('${(c['brands'] as Map?)?['name']}, ${dateTime(c['created_at'])}', style: context.text.bodySmall)]),
        if (c['status'] == 'planning') const Panel(children: [Row(children: [SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)), SizedBox(width: 12), Expanded(child: Text('Making the plan. This usually takes a few seconds, and it goes on if you leave.'))])]),
        if (c['status'] == 'failed') const Notice('The plan couldn’t be made. Nothing was started, and no credit was used. You can ask again.', mood: Mood.bad),
        if ((c['reply'] as String? ?? '').isNotEmpty) Panel(title: 'Answer', children: [SelectableText(c['reply'] as String)]),
        if (c['status'] == 'ready' && steps.isEmpty && (c['reply'] as String? ?? '').isEmpty) const Notice('We couldn’t turn that into a plan. Try saying which posters, posts or tasks you need.'),
        for (final (i, s) in steps.indexed) Panel(title: '${i + 1}. ${s['title']}', note: stepKinds[s['kind']], action: s['status'] == 'proposed' ? null : Pill(switch (s['status']) { 'skipped' => 'Skipped', 'done' => 'Started', 'failed' => 'Didn’t work', _ => humanize('${s['status']}') }, mood: moodOf('${s['status']}')), children: [
          if (stepWords(s).isNotEmpty) Text(stepWords(s)),
          if (s['status'] == 'done' && s['result_id'] != null && s['kind'] == 'task') TextButton(onPressed: () => context.push('/tasks/${s['result_id']}'), child: const Text('Open the task')),
          if (s['status'] == 'done' && s['result_id'] != null && s['kind'] == 'post') TextButton(onPressed: () => context.push('/posts/${s['result_id']}'), child: const Text('Open the post')),
          if (s['status'] == 'done' && s['result_id'] != null && s['kind'] == 'poster') TextButton(onPressed: () => openSite(context, '/app/${w!.slug}/modules/poster_design/${s['result_id']}'), child: const Text('Open the poster on the website')),
          if (open && const ['proposed', 'skipped'].contains(s['status'])) Act(s['status'] == 'proposed' ? 'Skip this' : 'Put it back', () => call('skip_command_step', {'p_step': s['id'], 'p_version': c['version'], 'p_skip': s['status'] == 'proposed'}), kind: Kind.quiet),
        ]),
        if (open && waiting.isNotEmpty) Panel(title: 'Your decision', note: 'Posters and posts are made as drafts, and still need your usual approval before anyone can use them.', children: [
          if (short) ...[const Text('One step needs a few more words first.'), TextButton(onPressed: () => openSite(context, '/app/${w!.slug}/modules/command_center/$id'), child: const Text('Finish it on the website'))]
          else Act(waiting.length == 1 ? 'Approve and start' : 'Approve and start ${waiting.length} steps', () => call('run_command', {'p_command': id, 'p_version': c['version']}), icon: Icons.check),
          Act('Cancel the plan', () => call('cancel_command', {'p_command': id}), kind: Kind.quiet, done: 'Cancelled.'),
        ]),
        if (const ['ready', 'done'].contains(c['status'])) Text(c['made_with'] == 'rules' ? 'Planned without AI. No AI credit was used.' : 'Planned by AI. It can make mistakes, so check each step.', style: context.text.bodySmall),
      ];
    }));
  }
}
