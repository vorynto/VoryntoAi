import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:path_provider/path_provider.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show LocalStorage;

/// The phone's own protected storage (Keychain, Keystore). Holds the sign-in and small choices.
const _safe = FlutterSecureStorage(iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock_this_device));

/// Keeps the sign-in in protected storage instead of an ordinary file.
class SafeSession extends LocalStorage {
  const SafeSession();
  static const _key = 'session';
  @override
  Future<void> initialize() async {}
  @override
  Future<String?> accessToken() => _read(_key);
  @override
  Future<bool> hasAccessToken() async => await _read(_key) != null;
  @override
  Future<void> persistSession(String persistSessionString) => _safe.write(key: _key, value: persistSessionString);
  @override
  Future<void> removePersistedSession() => _safe.delete(key: _key);
}

/// A phone restored from a backup can't open what the old one locked. Then it starts signed out.
Future<String?> _read(String key) async {
  try {
    return await _safe.read(key: key);
  } catch (_) {
    await _safe.deleteAll();
    return null;
  }
}

/// Small choices: the company, the brand, the colours.
abstract class Choices {
  Future<String?> read(String key);
  Future<void> write(String key, String? value);
}

class SafeChoices implements Choices {
  @override
  Future<String?> read(String key) => _read('choice.$key');
  @override
  Future<void> write(String key, String? value) => value == null ? _safe.delete(key: 'choice.$key') : _safe.write(key: 'choice.$key', value: value);
}

/// What was last seen, for when there is no connection. It is removed on signing out.
/// Customer chats, calls and money are never kept: see [Copies.keep].
abstract class Copies {
  Future<({DateTime at, Object? value})?> read(String key);
  Future<void> write(String key, Object? value);
  Future<void> clear();

  /// Lists people need on the road. Everything else needs a connection.
  static const keep = {'home', 'leads', 'lead', 'tasks', 'task', 'visits', 'visit', 'calendar', 'notifications', 'workspace', 'people'};
  static bool may(String key) => keep.contains(key.split('/').first);
}

class FileCopies implements Copies {
  Future<Directory> _dir() async => Directory('${(await getApplicationSupportDirectory()).path}/copies').create(recursive: true);
  Future<File> _file(String key) async => File('${(await _dir()).path}/${base64Url.encode(utf8.encode(key)).replaceAll('=', '')}');
  @override
  Future<({DateTime at, Object? value})?> read(String key) async {
    if (kIsWeb) return null;
    try {
      final m = jsonDecode(await (await _file(key)).readAsString()) as Map<String, dynamic>;
      final at = DateTime.parse(m['at'] as String);
      return DateTime.now().difference(at).inDays > 14 ? null : (at: at, value: m['value']);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> write(String key, Object? value) async {
    if (kIsWeb) return;
    try {
      await (await _file(key)).writeAsString(jsonEncode({'at': DateTime.now().toIso8601String(), 'value': value}));
    } catch (_) {
      // A full phone only loses the copy.
    }
  }

  @override
  Future<void> clear() async {
    if (kIsWeb) return;
    final d = await _dir();
    if (await d.exists()) await d.delete(recursive: true);
  }
}
