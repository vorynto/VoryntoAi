import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'api.dart';
import 'session.dart';

/// The companies this person works in. `locked` ones ask for a second sign-in step first.
final companiesProvider = FutureProvider<List<({String name, String slug, String status, bool locked})>>((ref) async {
  final user = ref.watch(sessionProvider.select((s) => s.door == Door.open ? s.user : null));
  if (user == null) return [];
  final db = ref.watch(dbProvider);
  final mine = rows((await look(ref, 'workspace/list', () async => await db.from('tenant_memberships').select('tenants(name, slug, status)').eq('user_id', user).eq('status', 'active'))).value);
  final step = await db.rpc<dynamic>('second_step_state').then<dynamic>((v) => v, onError: (Object _) => null) as Map?;
  final open = [for (final m in mine) if (m['tenants'] case final Map t) (name: t['name'] as String, slug: t['slug'] as String, status: t['status'] as String, locked: false)];
  final shut = [for (final t in rows(step?['workspaces'])) (name: t['name'] as String, slug: t['slug'] as String, status: 'active', locked: true)];
  return [...open.where((o) => !shut.any((s) => s.slug == o.slug)), ...shut]..sort((a, b) => a.name.compareTo(b.name));
});

/// Everything a screen needs to decide what to show. The database repeats every check on each change.
class Workspace {
  Workspace(this.raw, this.userId)
    : tenant = (raw['tenant'] as Map).cast(),
      member = (raw['member'] as Map).cast(),
      entitlements = rows(raw['entitlements']),
      brands = rows(raw['brands']),
      _can = {...(raw['permissions'] as List).cast<String>()};
  final Rec raw, tenant, member;
  final String userId;
  final List<Rec> entitlements, brands;
  final Set<String> _can;
  String get id => tenant['id'] as String;
  String get slug => tenant['slug'] as String;
  String get name => tenant['name'] as String;
  String get role => member['is_owner'] == true ? 'Owner' : ((member['roles'] as Map?)?['name'] as String? ?? 'Member');
  bool can(String p) => _can.contains(p);
  Rec? feature(String key) => entitlements.where((e) => e['feature_key'] == key).firstOrNull;

  /// In the plan, and finished enough to use.
  bool has(String module) {
    final f = feature('module.$module');
    return f?['has_access'] == true && f?['release_status'] != 'in_development';
  }

  bool get leads => has('crm') && can('leads.view');
  bool get social => has('social') && can('social.view');
  bool get chats => has('whatsapp') && can('whatsapp.view');
  bool get command => has('command_center') && can('agents.execute');
  bool get reports => has('analytics') && can('analytics.view');
  bool get calls => has('voice') && can('calls.view');
  bool get ads => [for (final p in const ['meta_ads', 'google_ads']) has(p) && can('$p.view')].contains(true);
  bool get approvals => const ['creative.view', 'social.view', 'meta_ads.view', 'google_ads.view', 'email.manage', 'approvals.decide'].any(can);
}

final workspaceProvider = FutureProvider<Workspace>((ref) async {
  final user = ref.watch(sessionProvider.select((s) => s.user)), slug = await ref.watch(companyProvider.future), db = ref.watch(dbProvider);
  if (user == null || slug == null) throw const FormatException('Choose a company first.');
  final got = await look<Rec>(ref, 'workspace/$slug', () async {
    final tenant = await db.from('tenants').select('id, name, slug, status').eq('slug', slug).maybeSingle();
    final member = tenant == null ? null : await db.from('tenant_memberships').select('is_owner, role_id, roles(name)').eq('tenant_id', tenant['id'] as String).eq('user_id', user).eq('status', 'active').maybeSingle();
    if (tenant == null || member == null) throw const FormatException('You no longer have access to this company.');
    final t = tenant['id'] as String, owner = member['is_owner'] == true, role = member['role_id'] as String?;
    final r = await Future.wait<dynamic>([
      db.rpc<dynamic>('get_entitlements', params: {'p_tenant': t}),
      db.from('brands').select('id, name').eq('tenant_id', t).eq('status', 'active').order('name', ascending: true),
      owner ? db.from('permissions').select('key') : role == null ? Future.value(const []) : db.from('role_permissions').select('key:permission_key').eq('role_id', role),
    ]);
    return {'tenant': tenant, 'member': member, 'entitlements': r[0], 'brands': r[1], 'permissions': [for (final p in rows(r[2])) p['key']]};
  });
  return Workspace(got.value, user);
});

/// The brand being looked at, or null for all of them.
final brandProvider = Provider<String?>((ref) {
  final chosen = ref.watch(brandChoiceProvider).value, w = ref.watch(workspaceProvider).value;
  return w != null && w.brands.any((b) => b['id'] == chosen) ? chosen : null;
});

typedef Person = ({String id, String name, bool active, bool leads});

/// Everyone in the company, for names and for choosing who does something.
final peopleProvider = FutureProvider<List<Person>>((ref) async {
  final w = await ref.watch(workspaceProvider.future), db = ref.watch(dbProvider);
  final got = await look<List<dynamic>>(ref, 'people/${w.slug}', () => Future.wait<dynamic>([
    db.from('tenant_memberships').select('user_id, is_owner, role_id, status, profiles(full_name, email)').eq('tenant_id', w.id),
    db.from('role_permissions').select('role_id').eq('tenant_id', w.id).eq('permission_key', 'leads.edit'),
  ]));
  final roles = {for (final r in rows(got.value[1])) r['role_id']};
  String name(Rec m) => ((m['profiles'] as Map?)?['full_name'] as String?)?.trim().nonEmpty ?? (m['profiles'] as Map?)?['email'] as String? ?? 'A teammate';
  return [
    for (final m in rows(got.value[0])) (id: m['user_id'] as String, name: name(m), active: m['status'] == 'active', leads: m['status'] == 'active' && (m['is_owner'] == true || roles.contains(m['role_id']))),
  ]..sort((a, b) => a.name.compareTo(b.name));
});

extension Names on List<Person> {
  String nameOf(Object? id) => id == null ? 'Nobody' : where((p) => p.id == id).firstOrNull?.name ?? 'Someone who left';
}

extension NonEmpty on String {
  String? get nonEmpty => isEmpty ? null : this;
}

/// Narrows a list to the chosen brand.
extension ForBrand on PostgrestFilterBuilder<PostgrestList> {
  PostgrestFilterBuilder<PostgrestList> brand(String? id, {bool orNone = false}) => id == null ? this : orNone ? or('brand_id.eq.$id,brand_id.is.null') : eq('brand_id', id);
}
