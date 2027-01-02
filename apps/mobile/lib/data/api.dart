import 'dart:async';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' show ClientException;
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config.dart';
import 'store.dart';

typedef Rec = Map<String, dynamic>;
List<Rec> rows(Object? v) => [for (final r in (v as List? ?? const [])) (r as Map).cast<String, dynamic>()];

/// One more try after a second, and then the copy. The library's own three would keep people waiting for seven.
const patience = PostgrestClientOptions(retryCount: 1);

// main() gives the real ones, and tests give their own.
final dbProvider = Provider<SupabaseClient>((_) => throw UnimplementedError());
final choicesProvider = Provider<Choices>((_) => SafeChoices());
final copiesProvider = Provider<Copies>((_) => FileCopies());

/// For pictures, files and words the website makes. It answers this app's token exactly as it answers a signed-in browser.
final webProvider = Provider<Dio>((ref) {
  final db = ref.watch(dbProvider), dio = Dio(BaseOptions(baseUrl: '$site/api', headers: appHeaders, connectTimeout: const Duration(seconds: 15), receiveTimeout: const Duration(seconds: 40)));
  dio.interceptors.add(InterceptorsWrapper(onRequest: (o, next) {
    final t = db.auth.currentSession?.accessToken;
    if (t != null) o.headers['authorization'] = 'Bearer $t';
    next.next(o);
  }));
  ref.onDispose(dio.close);
  return dio;
});

/// A picture only signed-in people may see.
final pictureProvider = FutureProvider.autoDispose.family<Uint8List, String>((ref, path) async {
  final r = await ref.watch(webProvider).get<List<int>>(path, options: Options(responseType: ResponseType.bytes));
  final hold = ref.keepAlive(), t = Timer(const Duration(minutes: 10), hold.close);
  ref.onDispose(t.cancel);
  return Uint8List.fromList(r.data!);
});

bool offline(Object e) => switch (e) {
  DioException() => e.response == null,
  AuthRetryableFetchException() => true,
  PostgrestException() => e.code == 'unreachable',
  _ => e is ClientException || e is TimeoutException || e.runtimeType.toString().contains('SocketException'),
};

/// The website's own words for what went wrong. It adds them to every answer it gives this app.
String friendly(Object e) {
  if (e is FormatException) return e.message;
  if (offline(e)) return 'There’s no connection. Check your internet and try again.';
  if (e is PostgrestException && (e.hint ?? '').isNotEmpty) return e.hint!;
  if (e is AuthException) return e.message;
  return 'Something went wrong. Try again in a moment.';
}

/// What a screen shows, and when it was kept if this is a copy from before the connection was lost.
typedef Seen<T> = ({T value, DateTime? kept});

/// Gets something fresh. Without a connection, gives the last copy if this kind of thing may be kept.
Future<Seen<T>> look<T>(Ref ref, String key, Future<T> Function() get) async {
  final copies = ref.read(copiesProvider);
  try {
    final v = await get().timeout(const Duration(seconds: 30));
    if (Copies.may(key)) await copies.write(key, v);
    return (value: v, kept: null);
  } catch (e) {
    if (!offline(e)) rethrow;
    final old = Copies.may(key) ? await copies.read(key) : null;
    if (old == null) rethrow;
    return (value: old.value as T, kept: old.at);
  }
}
