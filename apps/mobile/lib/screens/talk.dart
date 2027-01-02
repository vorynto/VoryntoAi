import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:uuid/uuid.dart';

import '../data/alerts.dart';
import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';
import 'home.dart';

/// Looks again every few seconds while the screen is open.
mixin _Again<T extends ConsumerStatefulWidget> on ConsumerState<T> {
  Timer? _t;
  void again();
  @override
  void initState() {
    super.initState();
    _t = Timer.periodic(const Duration(seconds: 12), (_) {
      if (WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed) again();
    });
  }

  @override
  void dispose() {
    _t?.cancel();
    super.dispose();
  }
}

class Bubble extends StatelessWidget {
  const Bubble({super.key, required this.who, required this.text, required this.when, this.mine = false, this.note = false, this.wrong});
  final String who, text, when;
  final bool mine, note;
  final String? wrong;
  @override
  Widget build(BuildContext context) => Align(
    alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
    child: Container(
      constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * .82),
      margin: const EdgeInsets.only(bottom: 9),
      padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
      decoration: BoxDecoration(color: note ? context.tone.warnTint : mine ? context.tone.tint : context.tone.sunken, borderRadius: BorderRadius.circular(13)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(who, style: context.text.bodySmall!.copyWith(fontWeight: FontWeight.w600)), const SizedBox(height: 2), SelectableText(text), const SizedBox(height: 3), Text(when, style: context.text.bodySmall), if (wrong != null) Text(wrong!, style: TextStyle(color: context.tone.danger, fontWeight: FontWeight.w600, fontSize: 12.5))]),
    ),
  );
}

final _chats = FutureProvider.autoDispose.family<Seen<List<dynamic>>, String>((ref, view) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider);
  return look(ref, 'chats', () {
    var x = ref.watch(dbProvider).from('whatsapp_chats').select('id, name, phone, waiting, needs_person, last_at, last_text, opted_out_at, brands(name), whatsapp_numbers(kind)').eq('tenant_id', w.id).brand(b).eq('status', view == 'closed' ? 'closed' : 'open');
    if (view == 'waiting') x = x.or('waiting.eq.true,needs_person.eq.true');
    if (view == 'mine') x = x.eq('assigned_to', w.userId);
    return x.order('last_at', ascending: false).limit(60);
  });
});
String _customer(Rec c) => (c['name'] as String?)?.nonEmpty ?? (c['phone'] == null ? 'Customer' : '+${c['phone']}');

class Inbox extends ConsumerStatefulWidget {
  const Inbox({super.key});
  @override
  ConsumerState<Inbox> createState() => _InboxState();
}

class _InboxState extends ConsumerState<Inbox> with _Again {
  String view = 'waiting';
  @override
  void again() => ref.invalidate(_chats(view));
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('WhatsApp inbox')),
    body: Column(children: [
      Padding(padding: const EdgeInsets.only(left: 16), child: Views(view, const {'waiting': 'Waiting', 'mine': 'Mine', 'open': 'All open', 'closed': 'Closed'}, (v) => setState(() => view = v))),
      Expanded(child: Showing<List<dynamic>>(of: _chats(view), again: again, builder: (d) => rows(d).isEmpty ? [Empty(view == 'waiting' ? 'Nobody is waiting' : 'No chats here', 'Customers who write on WhatsApp appear here.')] : [
        Panel(children: ruled([for (final c in rows(d)) Item(title: _customer(c), sub: '${c['last_text'] ?? ''}\n${[dateTime(c['last_at']), (c['brands'] as Map?)?['name'], if ((c['whatsapp_numbers'] as Map?)?['kind'] == 'practice') 'practice'].whereType<String>().join(', ')}', end: c['needs_person'] == true ? const Pill('Needs a person', mood: Mood.warn) : c['opted_out_at'] != null ? const Pill('Said STOP', mood: Mood.bad) : null, onTap: () => context.push('/inbox/${c['id']}'))])),
      ])),
    ]),
  );
}

final _chat = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  return look(ref, 'chat', () async {
    final r = await Future.wait<dynamic>([
      db.from('whatsapp_chats').select('*, brands(name), whatsapp_numbers(id, kind, status, mode)').eq('id', id).eq('tenant_id', w.id).maybeSingle(),
      db.from('whatsapp_messages').select('id, author, user_id, with_ai, kind, body, status, created_at').eq('chat_id', id).order('id', ascending: false).limit(100),
      db.from('whatsapp_quick_replies').select('id, title, body').eq('tenant_id', w.id).order('title', ascending: true),
    ]);
    if (r[0] == null) throw const FormatException('This chat was removed.');
    return {'chat': r[0], 'messages': rows(r[1]).reversed.toList(), 'quick': r[2]};
  });
});

class Chat extends ConsumerStatefulWidget {
  const Chat(this.id, {super.key});
  final String id;
  @override
  ConsumerState<Chat> createState() => _ChatState();
}

class _ChatState extends ConsumerState<Chat> with _Again {
  final words = TextEditingController();
  bool ai = false;

  /// Sending the same thing twice is refused by this key. A new one starts after each reply that went out.
  String key = const Uuid().v4();
  @override
  void dispose() {
    words.dispose();
    super.dispose();
  }

  @override
  void again() {
    ref.invalidate(_chat(widget.id));
    ref.invalidate(_chats);
  }

  Future<void> call(String fn, Map<String, dynamic> p) async {
    await ref.read(dbProvider).rpc<dynamic>(fn, params: {'p_chat': widget.id, ...p});
    again();
  }

  void put(String text, bool fromAi) => setState(() {
    words.text = text;
    ai = fromAi;
  });

  @override
  Widget build(BuildContext context) {
    final w = ref.watch(workspaceProvider).value, people = ref.watch(peopleProvider).value ?? const <Person>[];
    return Scaffold(
      appBar: AppBar(title: const Text('Chat')),
      body: Showing<Rec>(of: _chat(widget.id), again: again, builder: (d) {
        final c = (d['chat'] as Map).cast<String, dynamic>(), n = c['whatsapp_numbers'] as Map, name = _customer(c), quick = rows(d['quick']), reply = w?.can('whatsapp.reply') ?? false, practice = n['kind'] == 'practice', mode = c['mode'] as String? ?? n['mode'] as String, draft = c['draft'] as String? ?? '';
        final last = c['last_in_at'] as String?, out = c['opted_out_at'] as String?, ends = last == null ? null : at(last).add(const Duration(hours: 24)), late = ends == null || ends.isBefore(DateTime.now()), stopped = out != null && (last == null || !at(last).isAfter(at(out)));
        return [
          Row(children: [Expanded(child: Text(name, style: context.text.headlineMedium)), if (practice) const Pill('Practice'), if (out != null) const Pill('Said STOP', mood: Mood.bad)]),
          Padding(padding: const EdgeInsets.only(top: 3, bottom: 14), child: Text([(c['brands'] as Map?)?['name'], if (c['phone'] != null && c['name'] != '') '+${c['phone']}', 'given to ${people.nameOf(c['assigned_to']).toLowerCase() == 'nobody' ? 'nobody' : people.nameOf(c['assigned_to'])}'].whereType<String>().join(', '), style: context.quiet)),
          if (c['needs_person'] == true) Notice('This customer needs a person. ${chatReasons[c['reason']] ?? 'The assistant passed this chat on'}.', mood: Mood.warn),
          for (final m in rows(d['messages'])) Bubble(
            mine: !const ['customer', 'note'].contains(m['author']), note: m['author'] == 'note',
            who: switch (m['author']) { 'customer' => name, 'ai' => 'Assistant', 'system' => 'Automatic message', 'note' => 'Note by ${people.nameOf(m['user_id'])}', _ => '${people.nameOf(m['user_id'])}${m['with_ai'] == true ? ', from a suggestion' : ''}' },
            text: (m['body'] as String? ?? '').nonEmpty ?? kindOfMessage[m['kind']] ?? 'Something this app can’t show',
            when: [dateTime(m['created_at']), if (!const ['customer', 'note'].contains(m['author'])) sent[m['status']]].whereType<String>().join(', '),
            wrong: m['status'] == 'failed' ? 'It didn’t go out. The website says why.' : null,
          ),
          const SizedBox(height: 8),
          if (reply && stopped) const Notice('They wrote STOP, so nothing more can be sent unless they write again.')
          else if (reply && late) Notice(last == null ? 'They haven’t written to you yet, so WhatsApp only allows a template. You can send one on the website.' : 'More than 24 hours have passed since their last message, so WhatsApp only allows a template. You can send one on the website.')
          else if (reply) Panel(children: [
            if (draft.isNotEmpty) ...[Notice('Suggested reply: $draft', icon: Icons.auto_awesome_outlined), Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => put(draft, true), child: const Text('Use this')))],
            Write('Your reply', words, lines: 3, max: 4000),
            Row(children: [
              Act('Send', () async {
                if (words.text.trim().isEmpty) throw const FormatException('Write a reply first.');
                await call('send_chat_reply', {'p_body': words.text.trim(), 'p_seen': c['last_in_id'] ?? 0, 'p_with_ai': ai, 'p_key': key});
                key = const Uuid().v4();
                put('', false);
              }, icon: Icons.send),
              const Spacer(),
              if (quick.isNotEmpty) PopupMenuButton<String>(tooltip: 'Quick replies', itemBuilder: (_) => [for (final q in quick) PopupMenuItem(value: q['body'] as String, child: Text(q['title'] as String))], onSelected: (v) => put(v, false), child: Padding(padding: const EdgeInsets.all(12), child: Text('Quick replies', style: TextStyle(color: context.tone.link, fontWeight: FontWeight.w600)))),
            ]),
            if (!practice) Padding(padding: const EdgeInsets.only(top: 8), child: Text('You can reply until ${dateTime(ends!.toIso8601String())}.', style: context.text.bodySmall)),
          ]),
          if (reply) Panel(title: 'This chat', children: [
            Pick('Who answers', mode, {for (final e in chatModes.entries) if (e.key != 'ai' || n['mode'] == 'ai') e.key: e.value}, (v) => _try(() => call('set_chat_mode', {'p_mode': v}))),
            Pick('Given to', c['assigned_to'] as String?, {for (final p in people.where((p) => p.active)) p.id: p.name}, (v) => _try(() => call('assign_chat', {'p_user': v})), none: 'Nobody'),
            Wrap(spacing: 8, runSpacing: 8, children: [
              OutlinedButton(onPressed: () => sheet<void>(context, 'Add a note', _Note(save: (t) => call('add_chat_note', {'p_body': t}))), child: const Text('Add a note')),
              if (!practice && c['lead_id'] != null && (w?.leads ?? false)) OutlinedButton(onPressed: () => context.push('/leads/${c['lead_id']}'), child: const Text('Open their lead')),
              if (!practice && c['lead_id'] == null && c['phone'] != null && (w?.can('leads.edit') ?? false)) Act('Add to leads', () => call('make_chat_lead', const {}), kind: Kind.second, done: 'Added to leads.'),
              Act(c['status'] == 'open' ? 'Close chat' : 'Open again', () => call('close_chat', {'p_closed': c['status'] == 'open'}), kind: Kind.quiet),
            ]),
          ]),
        ];
      }),
    );
  }

  Future<void> _try(Future<void> Function() go) async {
    try {
      await go();
      if (mounted) say(context, 'Saved.');
    } catch (e) {
      if (mounted) say(context, friendly(e));
      again();
    }
  }
}

class _Note extends StatefulWidget {
  const _Note({required this.save});
  final Future<void> Function(String) save;
  @override
  State<_Note> createState() => _NoteState();
}

class _NoteState extends State<_Note> {
  final box = TextEditingController();
  @override
  void dispose() {
    box.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [Write('Only your team sees notes', box, lines: 2, max: 2000), Act('Add note', () async {
    await widget.save(box.text.trim());
    if (context.mounted) Navigator.pop(context);
  })]);
}

final _notices = FutureProvider.autoDispose<Seen<List<dynamic>>>((ref) async {
  final w = await ref.watch(workspaceProvider.future);
  return look(ref, 'notifications/${w.slug}', () async => (await ref.watch(webProvider).get<List<dynamic>>('/notifications', queryParameters: {'workspace': w.slug, 'list': 1})).data!);
});

/// The screen here for a page of the website, or null when only the website has it.
String? screenFor(String page) {
  final p = page.split('/').where((x) => x.isNotEmpty).toList();
  return switch (p) {
    ['approvals'] => '/approvals',
    ['tasks', final id] when _id.hasMatch(id) => '/tasks/$id',
    ['tasks'] => '/tasks',
    ['support', final id] when _id.hasMatch(id) => '/support/$id',
    ['billing'] => '/plan',
    ['modules', 'crm', 'appointments', final id] when _id.hasMatch(id) => '/visits/$id',
    ['modules', 'crm', final id] when _id.hasMatch(id) => '/leads/$id',
    ['modules', 'whatsapp', final id] when _id.hasMatch(id) => '/inbox/$id',
    ['modules', 'social', final id] when _id.hasMatch(id) => '/posts/$id',
    ['modules', 'meta_ads' || 'google_ads', final id] when _id.hasMatch(id) => '/campaigns/$id',
    _ => null,
  };
}

final _id = RegExp(r'^[0-9a-f-]{36}$');

class Notifications extends ConsumerWidget {
  const Notifications({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    void again() {
      ref.invalidate(_notices);
      ref.invalidate(unreadProvider);
    }

    return Scaffold(appBar: AppBar(title: const Text('Notifications')), body: Showing<List<dynamic>>(of: _notices, again: again, builder: (d) {
      final list = rows(d), w = ref.read(workspaceProvider).value!;
      Future<void> read(Object? id) async {
        await ref.read(dbProvider).rpc<dynamic>('mark_notifications_read', params: {'p_tenant': w.id, 'p_notification': id});
        again();
      }

      if (list.isEmpty) return const [Empty('Nothing yet', 'New leads, tasks and approvals for you will appear here.')];
      return [
        if (ref.watch(alertsOffProvider).value ?? false) const Notice('Alerts are off for this app. To get them, turn on notifications for Vorynto AI in your phone’s settings.', icon: Icons.notifications_off_outlined),
        if (list.any((n) => n['read'] != true)) Align(alignment: Alignment.centerRight, child: Act('Mark all as read', () => read(null), kind: Kind.quiet)),
        Panel(children: ruled([for (final n in list) Item(title: n['text'] as String, strong: n['read'] != true, sub: [if ((n['detail'] as String? ?? '').isNotEmpty) n['detail'], dateTime(n['at'])].join('\n'), end: n['read'] == true ? null : Semantics(label: 'New', child: Icon(Icons.circle, size: 9, color: context.tone.link)), onTap: () {
          if (n['read'] != true) read(n['id']).catchError((_) {});
          final to = screenFor(n['path'] as String);
          to == null ? openSite(context, '/app/${w.slug}/${n['path']}') : context.push(to);
        })])),
        TextButton(onPressed: () => openSite(context, '/app/${w.slug}/notifications'), child: const Text('Choose what you’re told about')),
      ];
    }));
  }
}

final _tickets = FutureProvider.autoDispose<Seen<List<dynamic>>>((ref) async {
  final w = await ref.watch(workspaceProvider.future);
  return look(ref, 'tickets', () => ref.watch(dbProvider).from('support_tickets').select('id, number, subject, status, last_message_at').eq('tenant_id', w.id).order('last_message_at', ascending: false).limit(100));
});

class Support extends ConsumerWidget {
  const Support({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(appBar: AppBar(title: const Text('Help and support')), body: Showing<List<dynamic>>(of: _tickets, again: () => ref.invalidate(_tickets), builder: (d) => [
    Padding(padding: const EdgeInsets.only(bottom: 14), child: Wrap(spacing: 8, runSpacing: 8, children: [FilledButton(onPressed: () => context.push('/support/new'), child: const Text('Ask our team')), OutlinedButton(onPressed: () => openSite(context, '/help-center'), child: const Text('Read the help centre'))])),
    Panel(title: 'Your tickets', children: rows(d).isEmpty ? const [Empty('No tickets yet', 'Write to us when something isn’t clear or doesn’t work.')] : ruled([for (final t in rows(d)) Item(title: t['subject'] as String, sub: 'Ticket ${t['number']}, ${dateTime(t['last_message_at'])}', end: Pill(ticketStatus[t['status']] ?? '', mood: moodOf(t['status'] as String)), onTap: () => context.push('/support/${t['id']}'))])),
  ]));
}

class NewTicket extends ConsumerStatefulWidget {
  const NewTicket({super.key});
  @override
  ConsumerState<NewTicket> createState() => _NewTicketState();
}

class _NewTicketState extends ConsumerState<NewTicket> {
  final subject = TextEditingController(), body = TextEditingController();
  String kind = 'question', urgent = 'normal';
  @override
  void dispose() {
    subject.dispose();
    body.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Ask our team')), body: ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 28), children: [
    Pick('What is it about?', kind, ticketKinds, (v) => setState(() => kind = v!)),
    Pick('How urgent is it?', urgent, const {'low': 'Low', 'normal': 'Normal', 'urgent': 'Urgent'}, (v) => setState(() => urgent = v!)),
    Write('In a few words', subject, max: 160), Write('What happened, or what do you need?', body, lines: 5, max: 8000),
    Act('Send', () async {
      final w = ref.read(workspaceProvider).value!, t = await ref.read(dbProvider).rpc<dynamic>('open_ticket', params: {'p_tenant': w.id, 'p_subject': subject.text.trim(), 'p_category': kind, 'p_priority': urgent, 'p_body': body.text.trim()}) as Map;
      ref.invalidate(_tickets);
      if (context.mounted) context.pushReplacement('/support/${t['id']}');
    }),
  ]));
}

final _ticket = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  return look(ref, 'ticket', () async {
    final r = await Future.wait<dynamic>([
      db.from('support_tickets').select('id, number, subject, status').eq('id', id).eq('tenant_id', w.id).maybeSingle(),
      db.from('support_messages').select('id, kind, body, author_user_id, created_at').eq('ticket_id', id).inFilter('kind', const ['customer', 'staff']).order('created_at', ascending: true).limit(300),
    ]);
    if (r[0] == null) throw const FormatException('This ticket couldn’t be found.');
    return {'ticket': r[0], 'messages': r[1]};
  });
});

class Ticket extends ConsumerStatefulWidget {
  const Ticket(this.id, {super.key});
  final String id;
  @override
  ConsumerState<Ticket> createState() => _TicketState();
}

class _TicketState extends ConsumerState<Ticket> {
  final words = TextEditingController();
  @override
  void dispose() {
    words.dispose();
    super.dispose();
  }

  Future<void> call(String fn, Map<String, dynamic> p) async {
    await ref.read(dbProvider).rpc<dynamic>(fn, params: {'p_ticket': widget.id, ...p});
    ref.invalidate(_ticket(widget.id));
    ref.invalidate(_tickets);
  }

  @override
  Widget build(BuildContext context) {
    final people = ref.watch(peopleProvider).value ?? const <Person>[];
    return Scaffold(appBar: AppBar(title: const Text('Ticket')), body: Showing<Rec>(of: _ticket(widget.id), again: () => ref.invalidate(_ticket(widget.id)), builder: (d) {
      final t = (d['ticket'] as Map).cast<String, dynamic>(), status = t['status'] as String;
      return [
        Text(t['subject'] as String, style: context.text.headlineMedium),
        Padding(padding: const EdgeInsets.only(top: 6, bottom: 16), child: Row(children: [Text('Ticket ${t['number']}', style: context.quiet), const SizedBox(width: 10), Pill(ticketStatus[status] ?? '', mood: moodOf(status))])),
        for (final m in rows(d['messages'])) Bubble(mine: m['kind'] != 'staff', who: m['kind'] == 'staff' ? 'Support team' : people.nameOf(m['author_user_id']), text: m['body'] as String? ?? '', when: dateTime(m['created_at'])),
        const SizedBox(height: 8),
        if (status == 'closed') const Notice('This ticket is closed. Open a new one if you need more help.') else ...[
          Write('Your message', words, lines: 3, max: 8000, hint: status == 'solved' ? 'Sending a message opens this ticket again.' : null),
          Wrap(spacing: 8, children: [Act('Send message', () async {
            await call('reply_to_ticket', {'p_body': words.text.trim()});
            words.clear();
          }), if (status != 'solved') Act('Mark as solved', () => call('solve_ticket', const {}), kind: Kind.second)]),
        ],
      ];
    }));
  }
}
