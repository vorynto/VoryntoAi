import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config.dart';

/// What an alert is about: which company, which page of it, and which notice in the list.
typedef Alert = ({String text, String slug, String path, int? notice});

/// Alerts on the phone. The plain version has none: it's used in tests, on the web, and in apps built without Firebase.
class Alerts {
  const Alerts();
  bool get on => false;

  /// Asks the person once, the way the phone does it. False when they said no.
  Future<bool> ask() async => false;
  Future<bool> allowed() async => true;

  /// This phone's address, each time it's confirmed or changes. [start] asks for it.
  Stream<String> get addresses => const Stream.empty();
  Future<void> start() async {}

  /// Gives the address up, so nothing can arrive any more.
  Future<void> stop() async {}

  /// Arrived while the app was open, and tapped from outside it.
  Stream<Alert> get arrived => const Stream.empty();
  Stream<Alert> get tapped => const Stream.empty();
  Future<Alert?> openedWith() async => null;
}

Alert _read(RemoteMessage m) => (text: m.notification?.body ?? '', slug: '${m.data['slug'] ?? ''}', path: '${m.data['path'] ?? ''}', notice: int.tryParse('${m.data['notice'] ?? ''}'));

class _Firebase extends Alerts {
  const _Firebase();
  FirebaseMessaging get _m => FirebaseMessaging.instance;
  @override
  bool get on => true;
  bool _yes(NotificationSettings s) => s.authorizationStatus == AuthorizationStatus.authorized || s.authorizationStatus == AuthorizationStatus.provisional;
  @override
  Future<bool> ask() async => _yes(await _m.requestPermission());
  @override
  Future<bool> allowed() async => _yes(await _m.getNotificationSettings());
  @override
  Stream<String> get addresses => _m.onRegistered;
  @override
  Future<void> start() => _m.register();
  @override
  Future<void> stop() => _m.unregister();
  @override
  Stream<Alert> get arrived => FirebaseMessaging.onMessage.map(_read);
  @override
  Stream<Alert> get tapped => FirebaseMessaging.onMessageOpenedApp.map(_read);
  @override
  Future<Alert?> openedWith() async => switch (await _m.getInitialMessage()) { final m? => _read(m), null => null };
}

/// Connects to Firebase when this app was built for it. A phone without Google's services still gets the app.
Future<Alerts> openAlerts() async {
  final own = defaultTargetPlatform == TargetPlatform.iOS ? firebaseIos : firebaseAndroid;
  if (kIsWeb || firebaseProject.isEmpty || own.app.isEmpty) return const Alerts();
  try {
    await Firebase.initializeApp(options: FirebaseOptions(apiKey: own.key, appId: own.app, messagingSenderId: firebaseSender, projectId: firebaseProject));
    return const _Firebase();
  } catch (_) {
    return const Alerts();
  }
}

final alertsProvider = Provider<Alerts>((_) => const Alerts());

/// Whether someone said no to alerts on this phone.
final alertsOffProvider = FutureProvider.autoDispose<bool>((ref) async {
  final a = ref.watch(alertsProvider);
  return a.on && !await a.allowed();
});
