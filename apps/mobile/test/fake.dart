import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:vorynto_ai/app.dart';
import 'package:vorynto_ai/config.dart';
import 'package:vorynto_ai/data/alerts.dart';
import 'package:vorynto_ai/data/api.dart';
import 'package:vorynto_ai/data/store.dart';

const me = '11111111-1111-4111-8111-111111111111', company = '22222222-2222-4222-8222-222222222222', lead = '33333333-3333-4333-8333-333333333333', visit = '44444444-4444-4444-8444-444444444444';

class MemoryChoices implements Choices {
  final kept = <String, String>{};
  @override
  Future<String?> read(String key) async => kept[key];
  @override
  Future<void> write(String key, String? value) async => value == null ? kept.remove(key) : kept[key] = value;
}

class MemoryCopies implements Copies {
  final kept = <String, String>{};
  @override
  Future<({DateTime at, Object? value})?> read(String key) async => kept[key] == null ? null : (at: DateTime.utc(2027, 1, 2, 6), value: jsonDecode(kept[key]!));
  @override
  Future<void> write(String key, Object? value) async => kept[key] = jsonEncode(value);
  @override
  Future<void> clear() async => kept.clear();
}

/// A phone that can get alerts, without Firebase.
class PhoneAlerts extends Alerts {
  bool says = true, registered = false;
  Alert? first;
  final _addresses = StreamController<String>.broadcast(), tap = StreamController<Alert>.broadcast(), arrive = StreamController<Alert>.broadcast();
  @override
  bool get on => true;
  @override
  Future<bool> ask() async => says;
  @override
  Future<bool> allowed() async => says;
  @override
  Stream<String> get addresses => _addresses.stream;
  @override
  Future<void> start() async {
    registered = true;
    _addresses.add('fid-of-this-phone');
  }

  @override
  Future<void> stop() async => registered = false;
  @override
  Stream<Alert> get arrived => arrive.stream;
  @override
  Stream<Alert> get tapped => tap.stream;
  @override
  Future<Alert?> openedWith() async => first;
}

/// A stand-in for the website. Answers what a company of two people would get, and writes down what the app asked for.
class Site {
  bool online = true, secondStep = false;
  String consent = 'granted';
  final asked = <(String, Map<String, dynamic>)>[];
  Alerts alerts = const Alerts();
  List<Object> notices = [];
  late final _web = Dio()..interceptors.add(InterceptorsWrapper(onRequest: (o, next) => next.resolve(Response(requestOptions: o, statusCode: 200, data: notices))));
  final choices = MemoryChoices(), copies = MemoryCopies();
  Map<String, dynamic>? sent(String fn) => asked.where((a) => a.$1 == 'rpc/$fn').lastOrNull?.$2;

  String _token(String aal) {
    String part(Object o) => base64Url.encode(utf8.encode(jsonEncode(o))).replaceAll('=', '');
    return '${part({'alg': 'HS256'})}.${part({'sub': me, 'aal': aal, 'exp': DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600, 'amr': []})}.x';
  }

  Map<String, dynamic> _session(String aal) => {'access_token': _token(aal), 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 3600, 'user': {'id': me, 'aud': 'authenticated', 'email': 'meera@example.test', 'app_metadata': <String, dynamic>{}, 'user_metadata': <String, dynamic>{}, 'created_at': '2027-01-01T00:00:00Z', 'factors': secondStep ? [{'id': 'f1', 'factor_type': 'totp', 'status': 'verified', 'created_at': '2027-01-01T00:00:00Z', 'updated_at': '2027-01-01T00:00:00Z'}] : null}};

  Object? _answer(String path, Map<String, dynamic> body) => switch (path) {
    'tenant_memberships' => [{'user_id': me, 'is_owner': true, 'role_id': null, 'status': 'active', 'roles': null, 'tenants': {'name': 'Kaveri Coffee', 'slug': 'kaveri', 'status': 'active'}, 'profiles': {'full_name': 'Meera Nair', 'email': 'meera@example.test'}}],
    'tenants' => [{'id': company, 'name': 'Kaveri Coffee', 'slug': 'kaveri', 'status': 'active'}],
    'rpc/second_step_state' => {'workspaces': <Object>[]},
    'rpc/get_entitlements' => [for (final k in ['crm', 'analytics', 'poster_design']) {'feature_key': 'module.$k', 'name': k, 'category': 'module', 'limit_type': 'boolean', 'has_access': true, 'release_status': 'available'}],
    'brands' => [{'id': 'b1', 'name': 'Kaveri'}],
    'permissions' => [for (final k in ['leads.view', 'leads.view_all', 'leads.edit', 'leads.manage', 'tasks.view', 'tasks.edit', 'analytics.view', 'creative.view', 'approvals.decide']) {'key': k}],
    'profiles' => [{'full_name': 'Meera Nair'}],
    'lead_stages' => [{'id': 's1', 'name': 'New', 'kind': 'open'}, {'id': 's2', 'name': 'Lost', 'kind': 'lost'}],
    'leads' => [{'id': lead, 'name': 'Divya Krishnan', 'phone': '98400 12345', 'phone_key': '919840012345', 'email': 'divya@example.test', 'city': '', 'interest': 'Bulk order', 'source': 'phone', 'consent': consent, 'stage_id': 's1', 'assigned_to': me, 'brand_id': 'b1', 'follow_up_at': '2027-01-01T05:00:00Z', 'follow_up_note': '', 'created_at': '2027-01-01T05:00:00Z', 'version': 3, 'lead_stages': {'name': 'New', 'kind': 'open'}, 'lead_scores': {'score': 75}, 'brands': {'name': 'Kaveri'}}],
    'approvals' => [{'id': 'a1', 'entity_type': 'email', 'entity_id': 'e1', 'version_id': 'v1', 'title': 'Pongal letter', 'note': '', 'status': 'pending', 'requested_at': '2027-01-01T05:00:00Z', 'decided_at': '2027-01-01T05:00:00Z', 'brands': {'name': 'Kaveri'}, 'requester': {'full_name': 'Arjun Das'}}],
    'appointments' => [{'id': visit, 'title': 'Tasting', 'name': 'Divya Krishnan', 'phone': '98400 12345', 'email': '', 'starts_at': '2027-01-01T05:00:00Z', 'ends_at': '2027-01-01T05:30:00Z', 'status': 'booked', 'place_kind': 'visit', 'place': '12 Anna Salai', 'note': 'Two people', 'host_id': me, 'lead_id': lead, 'tell_customer': false, 'brands': {'name': 'Kaveri'}, 'leads': {'id': lead, 'phone_key': '919840012345', 'consent': consent}}],
    'tasks' => [{'id': 't1', 'title': 'Print the brochure', 'details': '', 'status': 'todo', 'priority': 'normal', 'repeats': 'none', 'due_day': null, 'assigned_to': me, 'brands': null, 'leads': null, 'task_steps': <Object>[]}],
    'task_files' => [{'id': 'f1', 'name': 'Price list.pdf', 'bytes': 2400000}],
    'task_activities' => [{'id': 1, 'kind': 'file', 'body': '', 'meta': {'name': 'Price list.pdf'}, 'actor_user_id': me, 'created_at': '2027-01-01T05:00:00Z'}],
    'rpc/task_people' => [{'user_id': me, 'name': 'Meera Nair'}, {'user_id': 'u2', 'name': 'Arun Kumar'}],
    'emails' => [{'id': 'e1', 'subject': 'Happy Pongal', 'audience': ''}],
    'rpc/marketing_report' => {'now': {'leads': 4, 'won': 0, 'spend': 0}, 'before': {'leads': 2, 'won': 0, 'spend': 0}},
    _ when path.startsWith('rpc/') => null,
    _ => <Object>[],
  };

  Future<http.Response> _serve(http.Request r) async {
    if (!online) throw http.ClientException('no connection');
    expect(r.headers['x-app-build'], '$appBuild', reason: 'every request says which version of the app it is');
    final path = r.url.path.replaceFirst('/mobile/', '').replaceFirst('rest/v1/', ''), body = r.body.isEmpty ? <String, dynamic>{} : jsonDecode(r.body) as Map<String, dynamic>;
    asked.add((path, body));
    http.Response json(Object? o, [int status = 200]) => http.Response(o == null ? '' : jsonEncode(o), o == null ? 204 : status, headers: {'content-type': 'application/json; charset=utf-8', 'content-range': '0-0/0'}, request: r);
    if (path == 'auth/v1/token') return body['password'] == 'right-password' ? json(_session('aal1')) : json({'code': 'failed', 'error_code': 'invalid_credentials', 'message': 'That email and password don’t match.', 'msg': 'That email and password don’t match.'}, 400);
    if (path.endsWith('/challenge')) return json({'id': 'c1', 'expires_at': 9999999999});
    if (path.endsWith('/verify')) return json(_session('aal2'));
    if (path.startsWith('auth/')) return json(null);
    final answer = _answer(path, body);
    return json(r.headers['accept'] == 'application/vnd.pgrst.object+json' && answer is List ? answer.first : answer);
  }

  late final db = SupabaseClient('http://site.test/mobile', 'app', headers: appHeaders, httpClient: MockClient(_serve), postgrestOptions: patience, authOptions: const AuthClientOptions(autoRefreshToken: false, authFlowType: AuthFlowType.implicit));
  ProviderScope app() => ProviderScope(retry: (_, _) => null, overrides: [dbProvider.overrideWithValue(db), choicesProvider.overrideWithValue(choices), copiesProvider.overrideWithValue(copies), alertsProvider.overrideWithValue(alerts), webProvider.overrideWithValue(_web)], child: const VoryntoApp());
}
