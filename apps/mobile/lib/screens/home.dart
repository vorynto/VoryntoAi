import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show CountOption;

import '../config.dart';
import '../data/api.dart';
import '../data/session.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';

final homeProvider = FutureProvider.autoDispose<Seen<Rec>>((ref) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider), b = ref.watch(brandProvider), now = DateTime.now().toUtc().toIso8601String(), day = today();
  final none = Future<dynamic>.value();
  return look(ref, 'home/${w.slug}/${b ?? 'all'}', () async {
    final r = await Future.wait<dynamic>([
      w.reports ? db.rpc<dynamic>('marketing_report', params: {'p_tenant': w.id, 'p_from': addDays(day, -29), 'p_to': day, 'p_brand': b}) : none,
      w.leads ? db.from('leads').select('id, name, follow_up_at, follow_up_note').eq('tenant_id', w.id).brand(b).eq('assigned_to', w.userId).lte('follow_up_at', now).order('follow_up_at', ascending: true).limit(5) : none,
      db.from('tasks').select('id, title, due_day').eq('tenant_id', w.id).brand(b).eq('assigned_to', w.userId).neq('status', 'done').lte('due_day', day).order('due_day', ascending: true).limit(5),
      w.approvals ? db.from('approvals').select('id').eq('tenant_id', w.id).brand(b).eq('status', 'pending').limit(51) : none,
      w.chats ? db.from('whatsapp_chats').select('id').eq('tenant_id', w.id).brand(b).eq('status', 'open').eq('needs_person', true).limit(51) : none,
      w.leads ? db.from('leads').select('id, name, interest, source, lead_stages(name)').eq('tenant_id', w.id).brand(b).order('created_at', ascending: false).limit(4) : none,
      db.from('profiles').select('full_name').eq('id', w.userId).maybeSingle(),
    ]);
    return {'report': r[0], 'calls': r[1], 'tasks': r[2], 'approvals': (r[3] as List?)?.length, 'chats': (r[4] as List?)?.length, 'leads': r[5], 'name': (r[6] as Map?)?['full_name']};
  });
});

final unreadProvider = FutureProvider<int>((ref) async {
  final w = await ref.watch(workspaceProvider.future);
  return ref.watch(dbProvider).from('notifications').count(CountOption.exact).eq('tenant_id', w.id).filter('read_at', 'is', null);
});

/// The frame around the five main screens.
class Shell extends ConsumerWidget {
  const Shell({super.key, required this.nav});
  final StatefulNavigationShell nav;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Scaffold(
    body: nav,
    bottomNavigationBar: NavigationBar(selectedIndex: nav.currentIndex, onDestinationSelected: (i) => nav.goBranch(i, initialLocation: i == nav.currentIndex), destinations: const [
      NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
      NavigationDestination(icon: Icon(Icons.people_outline), selectedIcon: Icon(Icons.people), label: 'Leads'),
      NavigationDestination(icon: Icon(Icons.fact_check_outlined), selectedIcon: Icon(Icons.fact_check), label: 'Approvals'),
      NavigationDestination(icon: Icon(Icons.task_alt), label: 'Tasks'),
      NavigationDestination(icon: Icon(Icons.menu), label: 'More'),
    ]),
  );
}

class Home extends ConsumerWidget {
  const Home({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value, unread = ref.watch(unreadProvider).value ?? 0;
    return Scaffold(
      appBar: AppBar(title: Text(w?.name ?? ''), actions: [
        BrandButton(pick: ref.read(brandChoiceProvider.notifier).set),
        IconButton(tooltip: unread == 0 ? 'Notifications' : 'Notifications, $unread new', onPressed: () => context.push('/notifications'), icon: Badge(isLabelVisible: unread > 0, label: Text(unread > 99 ? '99+' : '$unread'), child: const Icon(Icons.notifications_outlined))),
      ]),
      body: Showing<Rec>(of: homeProvider, again: () {
        ref.invalidate(workspaceProvider);
        ref.invalidate(homeProvider);
        ref.invalidate(unreadProvider);
      }, builder: (d) {
        final report = d['report'] as Map?, n = report?['now'] as Map?, b = report?['before'] as Map?, first = (d['name'] as String? ?? '').trim().split(RegExp(r'\s+')).first;
        final spend = n?['spend'] as num? ?? 0, count = n?['leads'] as num? ?? 0, waiting = d['approvals'] as int? ?? 0, chats = d['chats'] as int? ?? 0;
        String many(int n) => n > 50 ? 'More than 50' : '$n';
        final calls = rows(d['calls']), todo = rows(d['tasks']), latest = rows(d['leads']);
        return [
          Padding(padding: const EdgeInsets.only(bottom: 16, top: 4), child: Text(first.isEmpty ? 'Good to see you.' : 'Good to see you, $first.', style: context.text.headlineMedium)),
          if (w != null && w.tenant['status'] != 'active') const Notice('This company is read-only at the moment. The owner can see why on the website.', mood: Mood.warn),
          if (waiting > 0) Panel(children: [Item(title: waiting == 1 ? 'One thing needs approval' : '${many(waiting)} things need approval', sub: 'Posters, posts, videos, ads and emails', onTap: () => context.go('/approvals'))]),
          if (chats > 0) Panel(children: [Item(title: chats == 1 ? 'A customer is waiting for a person' : '${many(chats)} customers are waiting for a person', sub: 'On WhatsApp', onTap: () => context.push('/inbox'))]),
          if (calls.isNotEmpty) Panel(title: 'Follow up now', children: ruled([for (final l in calls) Item(title: l['name'] as String, sub: [dateTime(l['follow_up_at']), l['follow_up_note']].where((x) => x != null && x != '').join('\n'), onTap: () => context.push('/leads/${l['id']}'))])),
          if (todo.isNotEmpty) Panel(title: 'Your tasks for today', children: ruled([for (final t in todo) Item(title: t['title'] as String, sub: due(t['due_day'] as String?)?.text, late: due(t['due_day'] as String?)?.late ?? false, onTap: () => context.push('/tasks/${t['id']}'))])),
          if (n != null) Panel(title: 'Last 30 days', action: TextButton(onPressed: () => context.push('/reports'), child: const Text('Report')), children: [
            Figures([
              ('New leads', number(count), change(count, b!['leads'] as num)),
              ('Sales won', number(n['won'] as num), change(n['won'] as num, b['won'] as num)),
              ('Ad spend', spend == 0 ? '–' : money((spend / 100).round() * 100), spend == 0 ? 'Not entered yet' : 'Entered by your team'),
              ('Cost per lead', spend == 0 || count == 0 ? '–' : money((spend / count / 100).round() * 100), spend == 0 || count == 0 ? 'Needs spend and leads' : 'Worked out from both'),
            ]),
          ]),
          if (latest.isNotEmpty) Panel(title: 'Newest leads', children: ruled([for (final l in latest) Item(title: l['name'] as String, sub: (l['interest'] as String?)?.nonEmpty ?? sources[l['source']], end: Pill((l['lead_stages'] as Map?)?['name'] as String? ?? ''), onTap: () => context.push('/leads/${l['id']}'))])),
          if (waiting + chats + calls.length + todo.length == 0) const Panel(children: [Empty('Nothing needs you right now', 'Follow-ups, tasks for today and approvals appear here.')]),
        ];
      }),
    );
  }
}

class Figures extends StatelessWidget {
  const Figures(this.items, {super.key});
  final List<(String, String, String)> items;
  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) => Wrap(spacing: 12, runSpacing: 16, children: [for (final (name, value, note) in items) SizedBox(width: (box.maxWidth - 12) / 2, child: MergeSemantics(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(name, style: context.quiet), const SizedBox(height: 2), Text(value, style: context.text.headlineMedium!.copyWith(fontSize: 22)), Text(note, style: context.text.bodySmall)])))]));
}

class More extends ConsumerWidget {
  const More({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value, light = ref.watch(coloursProvider).value == 'light';
    Widget to(IconData icon, String name, String path) => ListTile(contentPadding: EdgeInsets.zero, leading: Icon(icon, color: context.tone.link), title: Text(name, style: context.text.titleMedium), trailing: Icon(Icons.chevron_right, color: context.tone.muted, size: 20), onTap: () => context.push(path));
    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 28), children: [
        if (w != null) ...[
          Panel(children: ruled([
            if (w.command) to(Icons.auto_awesome_outlined, 'AI Command Center', '/command'),
            if (w.chats) to(Icons.chat_bubble_outline, 'WhatsApp inbox', '/inbox'),
            if (w.leads) to(Icons.event_available_outlined, 'Appointments', '/visits'),
            to(Icons.calendar_month_outlined, 'Calendar', '/calendar'),
            if (w.ads) to(Icons.campaign_outlined, 'Ad campaigns', '/campaigns'),
            if (w.calls) to(Icons.call_outlined, 'Call history', '/calls'),
            if (w.reports) to(Icons.bar_chart, 'Reports', '/reports'),
          ])),
          Panel(children: ruled([
            to(Icons.notifications_outlined, 'Notifications', '/notifications'),
            to(Icons.data_usage, 'Plan and usage', '/plan'),
            to(Icons.help_outline, 'Help and support', '/support'),
          ])),
          Panel(title: w.name, note: 'Your role: ${w.role}', children: [
            Item(title: 'Change company', onTap: () => context.push('/companies')),
          ]),
        ],
        Panel(title: 'You', children: [
          Fact('Email', ref.watch(dbProvider).auth.currentUser?.email),
          SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('Light colours'), value: light, onChanged: (v) => ref.read(coloursProvider.notifier).set(v ? 'light' : null)),
          Item(title: 'Password and sign-in security', sub: 'Opens the website', onTap: () => openSite(context, '/account/security')),
          Item(title: 'Privacy', sub: 'Opens the website', onTap: () => openSite(context, '/legal/privacy')),
          const SizedBox(height: 10),
          Act('Log out', () => ref.read(sessionProvider.notifier).signOut(), kind: Kind.second),
        ]),
        Center(child: Text('Version 1.0.$appBuild', style: context.text.bodySmall)),
      ]),
    );
  }
}
