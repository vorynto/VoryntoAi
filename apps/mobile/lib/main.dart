import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app.dart';
import 'config.dart';
import 'data/alerts.dart';
import 'data/api.dart';
import 'data/store.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // The website holds the keys and adds them on the way, so there are none in the app. 'app' only fills the space the library insists on.
  await Supabase.initialize(url: '$site/mobile', publishableKey: 'app', headers: appHeaders, postgrestOptions: patience, authOptions: const FlutterAuthClientOptions(localStorage: SafeSession(), detectSessionInUri: false));
  final alerts = await openAlerts();
  runApp(ProviderScope(retry: (_, _) => null, overrides: [alertsProvider.overrideWithValue(alerts), dbProvider.overrideWithValue(Supabase.instance.client)], child: const VoryntoApp()));
}
