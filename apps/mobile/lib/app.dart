import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'data/api.dart';
import 'data/session.dart';
import 'notice_board.dart';
import 'screens/approvals.dart';
import 'screens/command.dart';
import 'screens/enter.dart';
import 'screens/home.dart';
import 'screens/leads.dart';
import 'screens/results.dart';
import 'screens/talk.dart';
import 'screens/tasks.dart';
import 'screens/visits.dart';
import 'ui/theme.dart';

final routerProvider = Provider<GoRouter>((ref) {
  // The door decides where someone may be; changes to it move them.
  final changed = ValueNotifier(0);
  ref.listen(sessionProvider, (_, _) => changed.value++);
  ref.listen(companyProvider, (_, _) => changed.value++);
  String id(GoRouterState s) => s.pathParameters['id']!;
  GoRoute one(String path, Widget Function(GoRouterState) page, [List<GoRoute> inside = const []]) => GoRoute(path: path, builder: (_, s) => page(s), routes: inside);
  final router = GoRouter(
    refreshListenable: changed,
    redirect: (_, s) {
      final to = s.matchedLocation;
      switch (ref.read(sessionProvider).door) {
        case Door.closed: return to == '/login' ? null : '/login';
        case Door.code: return to == '/second-step' ? null : '/second-step';
        case Door.open: break;
      }
      final company = ref.read(companyProvider);
      if (company.hasValue && company.value == null) return to == '/companies' ? null : '/companies';
      return to == '/login' || to == '/second-step' ? '/' : null;
    },
    routes: [
      one('/login', (_) => const SignIn()), one('/second-step', (_) => const EnterCode()), one('/companies', (_) => const Companies()),
      StatefulShellRoute.indexedStack(builder: (_, _, nav) => Shell(nav: nav), branches: [
        for (final (path, page) in const [('/', Home()), ('/leads', Leads()), ('/approvals', Approvals()), ('/tasks', Tasks()), ('/more', More())]) StatefulShellBranch(routes: [one(path, (_) => page)]),
      ]),
      one('/leads/new', (_) => const LeadForm()), one('/leads/:id', (s) => Lead(id(s)), [one('edit', (s) => s.extra is Rec ? LeadForm(lead: s.extra! as Rec) : Lead(id(s)))]),
      one('/visits', (_) => const Visits()), one('/visits/:id', (s) => Visit(id(s))),
      one('/tasks/new', (s) => TaskForm(lead: s.uri.queryParameters['lead'], brand: s.uri.queryParameters['brand'])), one('/tasks/:id', (s) => Task(id(s)), [one('edit', (s) => s.extra is Rec ? TaskForm(task: s.extra! as Rec) : Task(id(s)))]),
      one('/posts', (_) => const Posts()), one('/posts/:id', (s) => Post(id(s))),
      one('/inbox', (_) => const Inbox()), one('/inbox/:id', (s) => Chat(id(s))),
      one('/command', (_) => const Commands()), one('/command/:id', (s) => Command(id(s))),
      one('/calendar', (_) => const Calendar()), one('/notifications', (_) => const Notifications()),
      one('/campaigns', (_) => const Campaigns()), one('/campaigns/:id', (s) => Campaign(id(s))),
      one('/calls', (_) => const Calls()), one('/calls/:id', (s) => Call(id(s))),
      one('/reports', (_) => const Reports()), one('/plan', (_) => const PlanAndUsage()),
      one('/support', (_) => const Support()), one('/support/new', (_) => const NewTicket()), one('/support/:id', (s) => Ticket(id(s))),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});

final boardKey = GlobalKey<ScaffoldMessengerState>();

class VoryntoApp extends ConsumerWidget {
  const VoryntoApp({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(noticeBoardProvider);
    return MaterialApp.router(
    scaffoldMessengerKey: boardKey,
    title: 'Vorynto AI',
    debugShowCheckedModeBanner: false,
    theme: theme(Brightness.light),
    darkTheme: theme(Brightness.dark),
    themeMode: ref.watch(coloursProvider).value == 'light' ? ThemeMode.light : ThemeMode.dark,
    routerConfig: ref.watch(routerProvider),
  );
  }
}
