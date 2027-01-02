import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'api.dart';

/// How far someone has come in. The database refuses anyone who skipped the code; this only chooses the screen.
enum Door { closed, code, open }

class Session extends Notifier<({Door door, String? user})> {
  @override
  ({Door door, String? user}) build() {
    final auth = ref.watch(dbProvider).auth, sub = auth.onAuthStateChange.listen((_) => _look(), onError: (_) => _look());
    ref.onDispose(sub.cancel);
    final now = _now();
    // The sign-in ran out while the app was closed.
    if (now.door == Door.closed) ref.read(copiesProvider).clear();
    return now;
  }

  ({Door door, String? user}) _now() {
    final auth = ref.read(dbProvider).auth, s = auth.currentSession;
    if (s == null) return (door: Door.closed, user: null);
    final needs = s.user.factors?.any((f) => f.status == FactorStatus.verified) ?? false;
    final passed = auth.mfa.getAuthenticatorAssuranceLevel().currentLevel == AuthenticatorAssuranceLevels.aal2;
    return (door: needs && !passed ? Door.code : Door.open, user: s.user.id);
  }

  void _look() {
    final next = _now();
    if (next == state) return;
    // However someone was signed out, nothing of the company's stays on the phone.
    if (next.door == Door.closed) ref.read(copiesProvider).clear();
    state = next;
  }

  Future<void> signIn(String email, String password) async {
    if (email.trim().isEmpty || password.isEmpty) throw const FormatException('Enter your email and password.');
    await ref.read(dbProvider).auth.signInWithPassword(email: email.trim(), password: password);
    _look();
  }

  Future<void> enterCode(String typed) async {
    final code = typed.replaceAll(RegExp(r'[\s-]'), ''), auth = ref.read(dbProvider).auth;
    if (!RegExp(r'^\d{6}$').hasMatch(code)) throw const FormatException('Enter the 6-digit code from your app.');
    final f = auth.currentUser?.factors?.where((f) => f.status == FactorStatus.verified).firstOrNull;
    if (f != null) await auth.mfa.challengeAndVerify(factorId: f.id, code: code);
    _look();
  }

  /// Leaves nothing of the company's on the phone, even without a connection.
  Future<void> signOut() async {
    try {
      await ref.read(dbProvider).auth.signOut(scope: SignOutScope.local);
    } catch (_) {
      // The sign-in is already gone from this phone; the website forgets it when it runs out.
    }
    for (final k in ['company', 'brand']) {
      await ref.read(choicesProvider).write(k, null);
    }
    _look();
  }
}

final sessionProvider = NotifierProvider<Session, ({Door door, String? user})>(Session.new);

/// Something small the phone remembers between visits.
class Choice extends AsyncNotifier<String?> {
  Choice(this.name);
  final String name;
  @override
  Future<String?> build() => ref.watch(choicesProvider).read(name);
  Future<void> set(String? v) async {
    state = AsyncData(v);
    await ref.read(choicesProvider).write(name, v);
  }
}

final companyProvider = AsyncNotifierProvider<Choice, String?>(() => Choice('company'));
final brandChoiceProvider = AsyncNotifierProvider<Choice, String?>(() => Choice('brand'));
final coloursProvider = AsyncNotifierProvider<Choice, String?>(() => Choice('colours'));
