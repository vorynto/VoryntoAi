import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';

const _columns = 'id, title, name, phone, email, starts_at, ends_at, status, place_kind, place, note, host_id, lead_id, tell_customer';
final _visits = FutureProvider.autoDispose.family<Seen<List<dynamic>>, String>((ref, view) async {
  final w = await ref.watch(workspaceProvider.future), b = ref.watch(brandProvider);
  return look(ref, 'visits/${w.slug}/${b ?? 'all'}/$view', () {
    final x = ref.watch(dbProvider).from('appointments').select(_columns).eq('tenant_id', w.id).brand(b), now = DateTime.now().toUtc().toIso8601String();
    return switch (view) {
      'mark' => x.eq('status', 'booked').lte('starts_at', now).order('starts_at', ascending: false).limit(100),
      'past' => x.neq('status', 'booked').order('starts_at', ascending: false).limit(100),
      _ => x.eq('status', 'booked').gt('starts_at', now).order('starts_at', ascending: true).limit(200),
    };
  });
});

Mood _mood(String status, bool ask) => ask ? Mood.warn : status == 'came' ? Mood.good : status == 'missed' ? Mood.bad : Mood.plain;
Widget _pill(Rec v) {
  final s = visitState(v['status'] as String, v['starts_at'] as String);
  return Pill(s.text, mood: _mood(v['status'] as String, s.ask));
}

class Visits extends ConsumerStatefulWidget {
  const Visits({super.key});
  @override
  ConsumerState<Visits> createState() => _VisitsState();
}

class _VisitsState extends ConsumerState<Visits> {
  String view = 'next';
  @override
  Widget build(BuildContext context) {
    final people = ref.watch(peopleProvider).value ?? const <Person>[];
    return Scaffold(
      appBar: AppBar(title: const Text('Appointments')),
      body: Column(children: [
        Padding(padding: const EdgeInsets.only(left: 16), child: Views(view, const {'next': 'Coming up', 'mark': 'Did they come?', 'past': 'Past'}, (v) => setState(() => view = v))),
        Expanded(child: Showing<List<dynamic>>(of: _visits(view), again: () => ref.invalidate(_visits(view)), builder: (d) {
          final list = rows(d), days = {for (final v in list) today(at(v['starts_at'] as String))};
          if (list.isEmpty) return [Empty(view == 'mark' ? 'All caught up' : view == 'next' ? 'Nothing coming up' : 'Nothing here', view == 'mark' ? 'Appointments wait here after they start, until someone says how it went.' : 'Times that customers book, and ones you book for them, appear here.')];
          return [for (final day in days) Panel(title: day == today() ? 'Today' : dayName(day), children: ruled([for (final v in list.where((v) => today(at(v['starts_at'] as String)) == day)) Item(title: v['name'] as String, sub: '${clock(v['starts_at'] as String)}, ${v['title']}\n${people.nameOf(v['host_id'])}', end: _pill(v), onTap: () => context.push('/visits/${v['id']}'))]))];
        })),
      ]),
    );
  }
}

final _visit = FutureProvider.autoDispose.family<Seen<Rec>, String>((ref, id) async {
  final w = await ref.watch(workspaceProvider.future);
  return look(ref, 'visit/$id', () async {
    // The lead comes back empty for someone who takes the appointment without having the lead.
    final v = await ref.watch(dbProvider).from('appointments').select('$_columns, brands(name), leads(id, phone_key, consent)').eq('id', id).eq('tenant_id', w.id).maybeSingle();
    if (v == null) throw const FormatException('This appointment was removed, or is no longer yours.');
    return v;
  });
});

class Visit extends ConsumerWidget {
  const Visit(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value, people = ref.watch(peopleProvider).value ?? const <Person>[], db = ref.read(dbProvider);
    void again() {
      ref.invalidate(_visit(id));
      ref.invalidate(_visits);
    }

    Future<void> call(String fn, Map<String, dynamic> p) async {
      await db.rpc<dynamic>(fn, params: {'p_visit': id, ...p});
      again();
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Appointment')),
      body: Showing<Rec>(of: _visit(id), again: again, builder: (v) {
        final starts = v['starts_at'] as String, status = v['status'] as String, s = visitState(status, starts), ahead = status == 'booked' && !s.ask, edit = w?.can('leads.edit') ?? false, lead = v['leads'] as Map?, no = lead?['consent'] == 'declined', phone = (v['phone'] as String).replaceAll(RegExp(r'[^\d+]'), ''), key = lead?['phone_key'] as String?;
        final minutes = at(v['ends_at'] as String).difference(at(starts)).inMinutes, told = v['tell_customer'] == true && (v['email'] as String).isNotEmpty;
        return [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: Text(v['name'] as String, style: context.text.headlineMedium)), const SizedBox(width: 10), _pill(v)]),
          Padding(padding: const EdgeInsets.only(top: 4, bottom: 16), child: Text([v['title'], (v['brands'] as Map?)?['name']].whereType<String>().join(', '), style: context.quiet)),
          if (no) const Notice('This person asked not to be contacted.', mood: Mood.warn),
          Padding(padding: const EdgeInsets.only(bottom: 14), child: Wrap(spacing: 8, runSpacing: 8, children: [
            if (!no && phone.isNotEmpty) FilledButton.icon(onPressed: () => open(context, 'tel:$phone'), icon: const Icon(Icons.call, size: 19), label: const Text('Call')),
            if (!no && key != null) OutlinedButton.icon(onPressed: () => open(context, 'https://wa.me/$key'), icon: const Icon(Icons.chat_bubble_outline, size: 19), label: const Text('WhatsApp')),
            if (v['place_kind'] == 'customer' && (v['place'] as String).isNotEmpty) OutlinedButton.icon(onPressed: () => open(context, 'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(v['place'] as String)}'), icon: const Icon(Icons.map_outlined, size: 19), label: const Text('Map')),
            if (lead != null) OutlinedButton(onPressed: () => context.push('/leads/${v['lead_id']}'), child: const Text('Open the lead')),
          ])),
          Panel(title: '${dayName(today(at(starts)))}, ${clock(starts)}', children: [
            Fact('Until', clock(v['ends_at'] as String)), Fact('Who takes it', people.nameOf(v['host_id'])), Fact('How you meet', places[v['place_kind']]), Fact('Place', v['place'] as String?), Fact('Phone', v['phone'] as String?), Fact('Note', v['note'] as String?),
          ]),
          if (edit && (s.ask || status == 'came' || status == 'missed')) Panel(title: s.ask ? 'How did it go?' : 'Put it right', children: [Wrap(spacing: 8, runSpacing: 8, children: [
            if (status != 'came') Act('They came', () => call('finish_appointment', {'p_came': true, 'p_note': ''}), done: 'Saved.'),
            if (status != 'missed') Act('They didn’t come', () => call('finish_appointment', {'p_came': false, 'p_note': ''}), kind: Kind.second, done: 'Saved.'),
          ])]),
          if (edit && ahead) Panel(title: 'Change it', note: told ? 'The customer gets an email if the time changes.' : 'The customer isn’t told. Call or message them yourself.', children: [Wrap(spacing: 8, runSpacing: 8, children: [
            OutlinedButton(onPressed: () async {
              final t = await pickTime(context, from: _clockOf(starts));
              if (t == null) return;
              try {
                await call('move_appointment', {'p_start': fromIndia(t), 'p_minutes': minutes, 'p_host': v['host_id']});
                if (context.mounted) say(context, 'Moved.');
              } catch (e) {
                if (context.mounted) say(context, friendly(e));
              }
            }, child: const Text('Choose another time')),
            Act('Cancel it', () => call('cancel_appointment', {'p_reason': ''}), kind: Kind.quiet, sure: 'Cancel this appointment? The time becomes free again.', done: 'Cancelled.'),
          ])]),
        ];
      }),
    );
  }
}

/// What an Indian clock shows at that moment, as the pickers want it.
DateTime _clockOf(String t) {
  final i = india(at(t));
  return DateTime(i.year, i.month, i.day, i.hour, i.minute);
}
