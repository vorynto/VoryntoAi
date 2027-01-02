import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../data/api.dart';
import '../data/session.dart';
import '../data/workspace.dart';
import '../ui/parts.dart';
import '../ui/theme.dart';

/// Our mark, drawn like apps/web/src/app/icon.svg.
class Mark extends StatelessWidget {
  const Mark({super.key, this.size = 46});
  final double size;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: CustomPaint(size: Size.square(size), painter: _Mark()));
}

class _Mark extends CustomPainter {
  @override
  void paint(Canvas c, Size s) {
    c.scale(s.width / 32);
    c.drawRRect(RRect.fromRectAndRadius(const Rect.fromLTWH(0, 0, 32, 32), const Radius.circular(7)), Paint()..color = const Color(0xff0f3d56));
    c.drawPath(Path()..moveTo(8, 9)..lineTo(16, 23)..lineTo(24, 9), Paint()..color = Colors.white..style = PaintingStyle.stroke..strokeWidth = 2.6..strokeCap = StrokeCap.round..strokeJoin = StrokeJoin.round);
    for (final x in [8.0, 24.0]) {
      c.drawCircle(Offset(x, 9), 3, Paint()..color = const Color(0xff14b8a6));
    }
  }

  @override
  bool shouldRepaint(_) => false;
}

class _Door extends StatelessWidget {
  const _Door({required this.title, required this.text, required this.children});
  final String title, text;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(child: Center(child: SingleChildScrollView(padding: const EdgeInsets.all(24), child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 420), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Align(alignment: Alignment.centerLeft, child: Mark()),
      const SizedBox(height: 26),
      Semantics(header: true, child: Text(title, style: context.text.headlineMedium)),
      const SizedBox(height: 8),
      Text(text, style: context.quiet),
      const SizedBox(height: 26),
      ...children,
    ]))))),
  );
}

class SignIn extends ConsumerStatefulWidget {
  const SignIn({super.key});
  @override
  ConsumerState<SignIn> createState() => _SignInState();
}

class _SignInState extends ConsumerState<SignIn> {
  final email = TextEditingController(), password = TextEditingController();
  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _Door(title: 'Log in', text: 'Use the same email and password as on the website.', children: [
    AutofillGroup(child: Column(children: [
      Write('Email', email, type: TextInputType.emailAddress, fill: const [AutofillHints.email]),
      Write('Password', password, secret: true, fill: const [AutofillHints.password]),
    ])),
    Act('Log in', () => ref.read(sessionProvider.notifier).signIn(email.text, password.text)),
    const SizedBox(height: 6),
    TextButton(onPressed: () => openSite(context, '/forgot-password'), child: const Text('Forgot your password?')),
    const SizedBox(height: 14),
    Text('This app is for people whose company already uses Vorynto AI. If a colleague invited you, open the link in their email first.', style: context.text.bodySmall, textAlign: TextAlign.center),
  ]);
}

class EnterCode extends ConsumerStatefulWidget {
  const EnterCode({super.key});
  @override
  ConsumerState<EnterCode> createState() => _EnterCodeState();
}

class _EnterCodeState extends ConsumerState<EnterCode> {
  final code = TextEditingController();
  @override
  void dispose() {
    code.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => _Door(title: 'Enter your code', text: 'Open your authenticator app and type the 6-digit code it shows for Vorynto AI.', children: [
    Write('Code', code, type: TextInputType.number, max: 8, fill: const [AutofillHints.oneTimeCode]),
    Act('Continue', () => ref.read(sessionProvider.notifier).enterCode(code.text)),
    TextButton(onPressed: () => openSite(context, '/second-step'), child: const Text('Lost your phone? Use a recovery code on the website')),
    TextButton(onPressed: () => ref.read(sessionProvider.notifier).signOut(), child: const Text('Log out')),
  ]);
}

class Companies extends ConsumerWidget {
  const Companies({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(companiesProvider);
    return _Door(title: 'Your companies', text: 'Choose where to work. You can change it later under More.', children: [
      ...switch (list) {
        AsyncValue(:final value?) => [
          if (value.isEmpty) const Notice('You don’t have a company here yet. If a colleague invited you, open the link in their email. New companies are set up on the website.'),
          for (final c in value) Panel(children: [Item(title: c.name, sub: c.locked ? 'Set up the second sign-in step on the website first' : c.status == 'active' ? null : 'Read-only at the moment', onTap: () async {
            if (c.locked) return openSite(context, '/account/security?need=${Uri.encodeComponent(c.slug)}');
            await ref.read(brandChoiceProvider.notifier).set(null);
            await ref.read(companyProvider.notifier).set(c.slug);
            if (context.mounted) context.go('/');
          })]),
        ],
        AsyncError(:final error) => [Notice(friendly(error), mood: Mood.warn), OutlinedButton(onPressed: () => ref.invalidate(companiesProvider), child: const Text('Try again'))],
        _ => [const Center(child: CircularProgressIndicator(semanticsLabel: 'Loading'))],
      },
      TextButton(onPressed: () => ref.read(sessionProvider.notifier).signOut(), child: const Text('Log out')),
    ]);
  }
}
