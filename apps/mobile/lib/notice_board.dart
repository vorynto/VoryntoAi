import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import 'app.dart';
import 'config.dart';
import 'data/alerts.dart';
import 'data/api.dart';
import 'data/session.dart';
import 'data/workspace.dart';
import 'screens/home.dart';
import 'screens/talk.dart';

/// Keeps this phone's alerts in step with who is signed in, and takes people to what an alert is about.
final noticeBoardProvider = Provider<void>((ref) {
  final alerts = ref.watch(alertsProvider);
  if (!alerts.on) return;
  Alert? waiting;
  bool inside() => ref.read(sessionProvider).door == Door.open && ref.read(companyProvider).value != null;

  Future<void> open(Alert a) async {
    if (ref.read(companyProvider).value != a.slug && a.slug.isNotEmpty) {
      await ref.read(brandChoiceProvider.notifier).set(null);
      await ref.read(companyProvider.notifier).set(a.slug);
    }
    final to = screenFor(a.path), router = ref.read(routerProvider)..go('/');
    to == null ? unawaited(launchUrl(Uri.parse('$site/app/${a.slug}/${a.path}'), mode: LaunchMode.externalApplication)) : unawaited(router.push(to));
    if (a.notice != null) {
      final w = await ref.read(workspaceProvider.future);
      await ref.read(dbProvider).rpc<dynamic>('mark_notifications_read', params: {'p_tenant': w.id, 'p_notification': a.notice});
    }
    ref.invalidate(unreadProvider);
  }

  /// An alert can be tapped before the app knows who is signed in. Then it waits at the door.
  void tap(Alert a) {
    waiting = a;
    if (!inside()) return;
    waiting = null;
    unawaited(open(a).catchError((_) {}));
  }

  Future<void> settle() async {
    final choices = ref.read(choicesProvider);
    try {
      if (ref.read(sessionProvider).door == Door.closed) {
        if (await choices.read('alerts') == null) return;
        await alerts.stop();
        await choices.write('alerts', null);
      } else if (inside()) {
        if (waiting case final a?) tap(a);
        if (await alerts.ask()) await alerts.start();
      }
    } catch (_) {
      // No connection. It is tried again the next time the app opens.
    }
  }

  final subs = [
    alerts.addresses.listen((address) async {
      if (ref.read(sessionProvider).door != Door.open) return;
      try {
        await ref.read(choicesProvider).write('alerts', 'on');
        await ref.read(dbProvider).rpc<dynamic>('register_device', params: {'p_address': address, 'p_platform': defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android'});
      } catch (_) {
        // As above.
      }
    }, onError: (_) {}),
    alerts.tapped.listen(tap),
    alerts.arrived.listen((a) {
      ref.invalidate(unreadProvider);
      final here = a.slug == ref.read(companyProvider).value;
      boardKey.currentState?.showSnackBar(SnackBar(content: Text(a.text), action: inside() ? SnackBarAction(label: here ? 'Open' : 'Switch and open', onPressed: () => tap(a)) : null));
    }),
  ];
  ref.onDispose(() {
    for (final s in subs) {
      s.cancel();
    }
  });
  var was = '';
  void look() {
    final now = '${ref.read(sessionProvider).door} ${inside()}';
    if (now == was) return;
    was = now;
    unawaited(settle());
  }

  ref.listen(sessionProvider, (_, _) => look());
  ref.listen(companyProvider, (_, _) => look());
  unawaited(alerts.openedWith().then((a) => a == null ? null : tap(a)).catchError((_) {}));
  look();
});
