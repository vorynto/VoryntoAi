import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import 'home.dart';

final _tasks = FutureProvider.autoDispose.family<Seen<List<dynamic>>, String>((ref, view) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider);
  return look(ref, 'tasks/${w.slug}/${b ?? 'all'}/$view', () {
    var x = ref.watch(dbProvider).from('tasks').select('id, title, status, priority, due_day, assigned_to, brands(name), leads(name), task_steps(done)').eq('tenant_id', w.id).brand(b);
    if (view != 'all') x = x.eq('assigned_to', w.userId);
    return view == 'done' ? x.eq('status', 'done').order('completed_at', ascending: false).limit(50) : x.neq('status', 'done').order('due_day', ascending: true, nullsFirst: false).limit(200);
  });
});

class Tasks extends ConsumerStatefulWidget {
  const Tasks({super.key});
  @override
  ConsumerState<Tasks> createState() => _TasksState();
}

class _TasksState extends ConsumerState<Tasks> {
  String view = 'mine';
  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, people = ref.watch(peopleProvider).value ?? const <Person>[];
    return Scaffold(
      appBar: AppBar(title: const Text('Tasks'), actions: [if (w?.can('tasks.edit') ?? false) IconButton(tooltip: 'New task', onPressed: () => context.push('/tasks/new'), icon: const Icon(Icons.add))]),
      body: Column(children: [
        Padding(padding: const EdgeInsets.only(left: 16), child: Views(view, {'mine': 'My tasks', if (w?.can('tasks.view') ?? false) 'all': 'Everyone', 'done': 'Done by me'}, (v) => setState(() => view = v))),
        Expanded(child: Showing<List<dynamic>>(of: _tasks(view), again: () => ref.invalidate(_tasks(view)), builder: (d) => rows(d).isEmpty ? [Empty(view == 'done' ? 'Nothing finished yet' : 'Nothing on the list', view == 'mine' ? 'Tasks given to you appear here.' : 'Tasks appear here.')] : [
          Panel(children: ruled([for (final t in rows(d)) Item(title: t['title'] as String, late: view != 'done' && (due(t['due_day'] as String?)?.late ?? false), sub: [[due(t['due_day'] as String?)?.text, if (view == 'all') people.nameOf(t['assigned_to']), (t['leads'] as Map?)?['name'], if (rows(t['task_steps']).isNotEmpty) '${rows(t['task_steps']).where((s) => s['done'] == true).length} of ${rows(t['task_steps']).length} steps'].whereType<String>().join(', ')].join(), end: t['status'] == 'doing' || t['priority'] == 'high' ? Pill(t['status'] == 'doing' ? 'In progress' : 'High', mood: Mood.warn) : null, onTap: () => context.push('/tasks/${t['id']}'))])),
        ])),
      ]),
    );
  }
}

final _task = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  return look(ref, 'task/$id', () async {
    final r = await Future.wait<dynamic>([
      db.from('tasks').select('*, brands(name), leads(id, name)').eq('id', id).eq('tenant_id', w.id).maybeSingle(),
      db.from('task_steps').select('id, title, done').eq('task_id', id).order('created_at', ascending: true),
      db.from('task_activities').select('id, kind, body, meta, actor_user_id, created_at').eq('task_id', id).order('id', ascending: false).limit(60),
      db.from('task_files').select('id, name, bytes').eq('task_id', id).order('created_at', ascending: true),
      db.rpc<dynamic>('task_people', params: {'p_task': id}),
    ]);
    if (r[0] == null) throw const FormatException('This task was removed, or is no longer yours.');
    return {'task': r[0], 'steps': r[1], 'history': r[2], 'files': r[3], 'readers': r[4]};
  });
});

class Task extends ConsumerStatefulWidget {
  const Task(this.id, {super.key});
  final String id;
  @override
  ConsumerState<Task> createState() => _TaskState();
}

class _TaskState extends ConsumerState<Task> {
  final words = TextEditingController();
  /// People chosen with the mention button, by id. Only those whose name is still in the comment are told.
  final told = <String, String>{};
  @override
  void dispose() {
    words.dispose();
    super.dispose();
  }

  void again() {
    ref.invalidate(_task(widget.id));
    ref.invalidate(_tasks);
    ref.invalidate(homeProvider);
  }

  Future<void> call(String fn, Map<String, dynamic> p) async {
    await ref.read(dbProvider).rpc<dynamic>(fn, params: p);
    again();
  }

  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, people = ref.watch(peopleProvider).value ?? const <Person>[];
    return Scaffold(
      appBar: AppBar(title: const Text('Task')),
      body: Showing<Rec>(of: _task(widget.id), again: again, builder: (d) {
        final t = (d['task'] as Map).cast<String, dynamic>(), steps = rows(d['steps']), act = (w?.can('tasks.edit') ?? false) || t['assigned_to'] == w?.userId, when = due(t['due_day'] as String?), lead = t['leads'] as Map?, status = t['status'] as String;
        return [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: Text(t['title'] as String, style: context.text.headlineMedium)), const SizedBox(width: 10), Pill(taskStatus[status]!, mood: moodOf(status))]),
          const SizedBox(height: 16),
          if (act) Padding(padding: const EdgeInsets.only(bottom: 14), child: Wrap(spacing: 8, runSpacing: 8, children: [
            if (status != 'done') Act('Mark as done', () => call('set_task_status', {'p_task': widget.id, 'p_status': 'done'}), icon: Icons.check, done: 'Done.'),
            if (status == 'todo') Act('Start', () => call('set_task_status', {'p_task': widget.id, 'p_status': 'doing'}), kind: Kind.second),
            if (status == 'done') Act('Open it again', () => call('set_task_status', {'p_task': widget.id, 'p_status': 'todo'}), kind: Kind.second),
          ])),
          Panel(title: 'Details', children: [
            if ((t['details'] as String? ?? '').isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 14), child: SelectableText(t['details'] as String)),
            Fact('Who does it', people.nameOf(t['assigned_to'])), Fact('Due', when?.text, mood: when != null && when.late && status != 'done' ? Mood.bad : Mood.plain),
            Fact('Brand', (t['brands'] as Map?)?['name'] as String? ?? 'Whole company'), Fact('Priority', priorities[t['priority']]), Fact('Repeats', t['repeats'] == 'none' ? null : repeats[t['repeats']]),
            if (lead != null && (w?.leads ?? false)) Item(title: lead['name'] as String, sub: 'Open their lead', onTap: () => context.push('/leads/${lead['id']}')),
            if (w?.can('tasks.edit') ?? false) OutlinedButton(onPressed: () => context.push('/tasks/${widget.id}/edit', extra: t), child: const Text('Edit')),
          ]),
          if (act || steps.isNotEmpty) Panel(title: 'Steps', action: act ? TextButton(onPressed: () => sheet<void>(context, 'Add steps', _Words(label: 'One on each line', button: 'Add', save: (v) => call('add_task_steps', {'p_task': widget.id, 'p_titles': v.split('\n')}))), child: const Text('Add')) : null, children: steps.isEmpty ? [Text('Break the work into smaller parts and tick them off.', style: context.quiet)] : [
            for (final s in steps) CheckboxListTile(contentPadding: EdgeInsets.zero, controlAffinity: ListTileControlAffinity.leading, value: s['done'] == true, title: Text(s['title'] as String), onChanged: !act ? null : (v) async {
              try {
                await call('set_task_step', {'p_step': s['id'], 'p_done': v});
              } catch (e) {
                if (context.mounted) say(context, friendly(e));
              }
            }),
          ]),
          if (rows(d['files']).isNotEmpty) Panel(title: 'Files', children: [Text('These open on the website.', style: context.quiet), ...ruled([for (final f in rows(d['files'])) Item(title: f['name'] as String, sub: fileSize(f['bytes'] as int), onTap: () => openSite(context, '/app/${w?.slug}/tasks/${widget.id}'))])]),
          Panel(title: 'Comments and history', children: [
            if (act) ...[Write('Comment', words, lines: 2, max: 2000), Wrap(spacing: 8, runSpacing: 8, children: [Act('Add comment', () async {
              final text = words.text.trim();
              await call('comment_on_task', {'p_task': widget.id, 'p_body': text, 'p_mentions': [for (final p in told.entries) if (text.contains('@${p.value}')) p.key]});
              words.clear();
              told.clear();
            }, kind: Kind.second), if (rows(d['readers']).any((p) => p['user_id'] != w?.userId)) TextButton(onPressed: () => sheet<void>(context, 'Mention a teammate', Builder(builder: (c) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: ruled([for (final p in rows(d['readers'])) if (p['user_id'] != w?.userId) Item(title: p['name'] as String, onTap: () {
              told[p['user_id'] as String] = p['name'] as String;
              words.text = '${words.text.trimRight()}${words.text.trim().isEmpty ? '' : ' '}@${p['name']} ';
              Navigator.pop(c);
            })])))), child: const Text('Mention someone'))]), const SizedBox(height: 12)],
            ...ruled([for (final a in rows(d['history'])) Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(switch (a['kind']) { 'created' => 'Task added', 'status' => 'Moved to ${taskStatus[(a['meta'] as Map)['to']]}', 'assigned' => (a['meta'] as Map)['to'] == null ? 'Taken off everyone’s list' : 'Given to ${people.nameOf((a['meta'] as Map)['to'])}', 'edited' => 'Details changed', 'file' => 'Added the file ${(a['meta'] as Map)['name']}', 'file_removed' => 'Removed the file ${(a['meta'] as Map)['name']}', _ => 'Comment' }, style: context.text.titleMedium),
              if ((a['body'] as String? ?? '').isNotEmpty) Text(a['body'] as String),
              Text('${dateTime(a['created_at'])}, ${a['actor_user_id'] == null ? 'by an automation' : people.nameOf(a['actor_user_id'])}', style: context.text.bodySmall),
            ]))]),
          ]),
        ];
      }),
    );
  }
}

class _Words extends StatefulWidget {
  const _Words({required this.label, required this.button, required this.save});
  final String label, button;
  final Future<void> Function(String) save;
  @override
  State<_Words> createState() => _WordsState();
}

class _WordsState extends State<_Words> {
  final box = TextEditingController();
  @override
  void dispose() {
    box.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Write(widget.label, box, lines: 3), Act(widget.button, () async {
    await widget.save(box.text);
    if (context.mounted) Navigator.pop(context);
  })]);
}

class TaskForm extends ConsumerStatefulWidget {
  const TaskForm({super.key, this.task, this.lead, this.brand});
  final Rec? task;
  final String? lead, brand;
  @override
  ConsumerState<TaskForm> createState() => _TaskFormState();
}

class _TaskFormState extends ConsumerState<TaskForm> {
  late final Rec v = widget.task ?? const {};
  late final title = TextEditingController(text: v['title'] as String?), details = TextEditingController(text: v['details'] as String?);
  late String priority = v['priority'] as String? ?? 'normal', again = v['repeats'] as String? ?? 'none';
  late String? day = v['due_day'] as String?, brand = v['brand_id'] as String? ?? widget.brand, who = widget.task == null ? null : v['assigned_to'] as String?, lead = v['lead_id'] as String? ?? widget.lead;
  bool fresh = true;
  @override
  void dispose() {
    title.dispose();
    details.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, people = ref.watch(peopleProvider).value ?? const <Person>[], edit = widget.task != null;
    if (fresh && w != null) {
      fresh = false;
      if (!edit) who = w.userId;
    }
    return Scaffold(
      appBar: AppBar(title: Text(edit ? 'Edit task' : 'New task')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 28), children: [
        Write('What needs doing', title, max: 160), Write('Details', details, lines: 3, max: 4000),
        Pick('Who does it', who, {for (final p in people.where((p) => p.active)) p.id: p.id == w?.userId ? '${p.name} (you)' : p.name}, (x) => setState(() => who = x), none: 'Nobody yet'),
        if (lead == null) Pick('Brand', brand, {for (final b in w?.brands ?? const <Rec>[]) b['id'] as String: b['name'] as String}, (x) => setState(() => brand = x), none: 'Whole company'),
        Row(children: [Expanded(child: OutlinedButton.icon(onPressed: () async {
          final now = DateTime.parse(today()), d = await showDatePicker(context: context, initialDate: day == null ? now : DateTime.parse(day!), firstDate: now.subtract(const Duration(days: 365)), lastDate: now.add(const Duration(days: 730)));
          if (d != null) setState(() => day = '${d.year}-${'${d.month}'.padLeft(2, '0')}-${'${d.day}'.padLeft(2, '0')}');
        }, icon: const Icon(Icons.event, size: 19), label: Text(day == null ? 'Choose a due day' : 'Due ${shortDay(day!)}'))), if (day != null) IconButton(tooltip: 'No due day', onPressed: () => setState(() => day = null), icon: const Icon(Icons.close))]),
        const SizedBox(height: 14),
        Pick('Priority', priority, priorities, (x) => setState(() => priority = x!)), Pick('Repeats', again, repeats, (x) => setState(() => again = x!)),
        Act(edit ? 'Save' : 'Add task', () async {
          await ref.read(dbProvider).rpc<dynamic>('save_task', params: {'p_tenant': w!.id, 'p_task': v['id'], 'p_version': v['version'] ?? 0, 'p_brand': brand, 'p_title': title.text.trim(), 'p_details': details.text.trim(), 'p_priority': priority, 'p_due': day, 'p_repeats': again, 'p_assign_to': who, 'p_lead': lead});
          ref.invalidate(_tasks);
          ref.invalidate(homeProvider);
          if (edit) ref.invalidate(_task(v['id'] as String));
          if (context.mounted) context.pop();
        }),
      ]),
    );
  }
}

typedef Event = ({String day, String title, String sub, String? path, IconData icon});
final _month = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, month) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider), b = ref.watch(brandProvider);
  final m = DateTime.parse('$month-01'), last = '$month-${DateTime(m.year, m.month + 1, 0).day}', from = fromIndia(m), to = fromIndia(DateTime(m.year, m.month + 1)), none = Future<dynamic>.value();
  return look(ref, 'calendar/${w.slug}/${b ?? 'all'}/$month', () async {
    final r = await Future.wait<dynamic>([
      db.from('calendar_entries').select('id, title, kind, from_day, to_day').eq('tenant_id', w.id).brand(b, orNone: true).lte('from_day', last).gte('to_day', '$month-01').order('from_day', ascending: true).limit(300),
      w.social ? db.from('social_posts').select('id, title, status, scheduled_at').eq('tenant_id', w.id).brand(b).gte('scheduled_at', from).lt('scheduled_at', to).not('status', 'in', '(archived,cancelled)').order('scheduled_at', ascending: true).limit(300) : none,
      db.from('tasks').select('id, title, status, due_day').eq('tenant_id', w.id).brand(b).gte('due_day', '$month-01').lte('due_day', last).order('due_day', ascending: true).limit(300),
      w.leads ? db.from('leads').select('id, name, follow_up_at').eq('tenant_id', w.id).brand(b).gte('follow_up_at', from).lt('follow_up_at', to).order('follow_up_at', ascending: true).limit(300) : none,
      w.leads ? db.from('appointments').select('id, name, title, starts_at').eq('tenant_id', w.id).brand(b).neq('status', 'cancelled').gte('starts_at', from).lt('starts_at', to).order('starts_at', ascending: true).limit(300) : none,
    ]);
    return {'plans': r[0], 'posts': r[1], 'tasks': r[2], 'leads': r[3], 'visits': r[4]};
  });
});

/// Everything in a month as one list, by day. A month grid doesn't fit a phone.
List<Event> eventsOf(Rec d) => [
  for (final p in rows(d['plans'])) (day: p['from_day'] as String, title: p['title'] as String, sub: [humanize(p['kind'] as String), if (p['to_day'] != p['from_day']) 'until ${shortDay(p['to_day'] as String)}'].join(', '), path: null, icon: Icons.flag_outlined),
  for (final p in rows(d['posts'])) (day: today(at(p['scheduled_at'] as String)), title: p['title'] as String, sub: 'Post, ${clock(p['scheduled_at'] as String)}, ${(postStatus[p['status']] ?? humanize(p['status'] as String)).toLowerCase()}', path: '/posts/${p['id']}', icon: Icons.photo_outlined),
  for (final t in rows(d['tasks'])) (day: t['due_day'] as String, title: t['title'] as String, sub: 'Task, ${taskStatus[t['status']]!.toLowerCase()}', path: '/tasks/${t['id']}', icon: Icons.task_alt),
  for (final v in rows(d['visits'])) (day: today(at(v['starts_at'] as String)), title: v['name'] as String, sub: '${v['title']}, ${clock(v['starts_at'] as String)}', path: '/visits/${v['id']}', icon: Icons.event_available_outlined),
  for (final l in rows(d['leads'])) (day: today(at(l['follow_up_at'] as String)), title: l['name'] as String, sub: 'Follow up, ${clock(l['follow_up_at'] as String)}', path: '/leads/${l['id']}', icon: Icons.call_outlined),
]..sort((a, b) => a.day.compareTo(b.day));

class Calendar extends ConsumerStatefulWidget {
  const Calendar({super.key});
  @override
  ConsumerState<Calendar> createState() => _CalendarState();
}

class _CalendarState extends ConsumerState<Calendar> {
  String month = today().substring(0, 7);
  void step(int n) {
    final m = DateTime.parse('$month-01'), t = DateTime(m.year, m.month + n);
    setState(() => month = '${t.year}-${'${t.month}'.padLeft(2, '0')}');
  }

  @override
  Widget build(BuildContext context) {
    final m = DateTime.parse('$month-01');
    return Scaffold(
      appBar: AppBar(title: const Text('Calendar')),
      body: Column(children: [
        Row(children: [IconButton(tooltip: 'Month before', onPressed: () => step(-1), icon: const Icon(Icons.chevron_left)), Expanded(child: Text('${shortDay('$month-01').split(' ')[1]} ${m.year}', textAlign: TextAlign.center, style: context.text.titleLarge)), IconButton(tooltip: 'Next month', onPressed: () => step(1), icon: const Icon(Icons.chevron_right))]),
        Expanded(child: Showing<Rec>(of: _month(month), again: () => ref.invalidate(_month(month)), builder: (d) {
          final all = eventsOf(d), days = {for (final e in all) e.day};
          if (all.isEmpty) return const [Empty('Nothing in this month', 'Posts, tasks, appointments, follow-ups and campaigns with a date appear here.')];
          return [for (final day in days) Panel(title: day == today() ? 'Today' : dayName(day), children: ruled([for (final e in all.where((e) => e.day == day)) Row(children: [Icon(e.icon, size: 20, color: context.tone.link), const SizedBox(width: 11), Expanded(child: Item(title: e.title, sub: e.sub, onTap: e.path == null ? null : () => context.push(e.path!)))])]))];
        })),
      ]),
    );
  }
}
