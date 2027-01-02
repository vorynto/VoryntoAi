import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

import 'fake.dart';

void main() {
  Future<void> start(WidgetTester t, Site f) async {
    t.view.physicalSize = const Size(390, 1400);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await t.pumpWidget(f.app());
    await t.pumpAndSettle();
  }

  Future<void> signIn(WidgetTester t, {String password = 'right-password'}) async {
    await t.enterText(find.widgetWithText(TextField, 'Email'), 'meera@example.test');
    await t.enterText(find.widgetWithText(TextField, 'Password'), password);
    await t.tap(find.widgetWithText(FilledButton, 'Log in'));
    await t.pumpAndSettle();
  }

  Future<void> enter(WidgetTester t, Site f) async {
    f.choices.kept['company'] = 'kaveri';
    await start(t, f);
    await signIn(t);
  }

  testWidgets('a wrong password is refused in the website’s words, and the right one leads to the companies', (t) async {
    final f = Site();
    await start(t, f);
    await signIn(t, password: 'wrong');
    expect(find.text('That email and password don’t match.'), findsOneWidget);
    await signIn(t);
    expect(find.text('Your companies'), findsOneWidget);
    await t.tap(find.text('Kaveri Coffee'));
    await t.pumpAndSettle();
    expect(find.text('Good to see you, Meera.'), findsOneWidget);
    expect(find.text('One thing needs approval'), findsOneWidget);
    expect(find.text('Up 100%'), findsOneWidget);
    expect(find.text('Not entered yet'), findsOneWidget, reason: 'a missing number is never shown as zero');
  });

  testWidgets('someone with a second step sees nothing until they enter the code', (t) async {
    final f = Site()..secondStep = true;
    await enter(t, f);
    expect(find.text('Enter your code'), findsOneWidget);
    expect(f.asked.any((a) => a.$1 == 'leads'), false);
    await t.enterText(find.widgetWithText(TextField, 'Code'), '12 34 56');
    await t.tap(find.text('Continue'));
    await t.pumpAndSettle();
    expect(find.text('Good to see you, Meera.'), findsOneWidget);
  });

  testWidgets('without a connection it shows the last copy and says so; logging out removes every copy', (t) async {
    final f = Site();
    await enter(t, f);
    await t.tap(find.text('Leads'));
    await t.pumpAndSettle();
    expect(find.text('Divya Krishnan'), findsOneWidget);
    f.online = false;
    await t.fling(find.text('Divya Krishnan'), const Offset(0, 500), 1500);
    await t.pumpAndSettle();
    await t.pump(const Duration(seconds: 2));
    await t.pumpAndSettle();
    expect(find.textContaining('You’re offline. This is from 2 Jan 2027'), findsOneWidget);
    expect(find.text('Divya Krishnan'), findsOneWidget);
    await t.tap(find.text('More'));
    await t.pumpAndSettle();
    await t.ensureVisible(find.text('Log out'));
    await t.tap(find.text('Log out'));
    await t.pumpAndSettle();
    expect(find.text('Use the same email and password as on the website.'), findsOneWidget);
    expect(f.copies.kept, isEmpty);
    expect(f.choices.kept, isEmpty);
  });

  testWidgets('parts outside the plan don’t appear', (t) async {
    final f = Site();
    await enter(t, f);
    await t.tap(find.text('More'));
    await t.pumpAndSettle();
    expect(find.text('Reports'), findsOneWidget);
    for (final name in ['WhatsApp inbox', 'AI Command Center', 'Call history', 'Ad campaigns']) {
      expect(find.text(name), findsNothing, reason: name);
    }
  });

  testWidgets('nobody is offered a way to contact someone who asked not to be contacted', (t) async {
    final f = Site()..consent = 'declined';
    await enter(t, f);
    await t.tap(find.text('Divya Krishnan').first);
    await t.pumpAndSettle();
    expect(find.text('This person asked not to be contacted.'), findsOneWidget);
    for (final b in ['Call', 'WhatsApp', 'Email']) {
      expect(find.widgetWithText(OutlinedButton, b), findsNothing);
      expect(find.widgetWithText(FilledButton, b), findsNothing);
    }
  });

  testWidgets('asking for changes needs a reason', (t) async {
    final f = Site();
    await enter(t, f);
    await t.tap(find.text('Approvals'));
    await t.pumpAndSettle();
    await t.tap(find.text('Ask for changes'));
    await t.pumpAndSettle();
    expect(find.text('Say what should change, so they know what to do.'), findsOneWidget);
    expect(f.sent('decide_approval'), null);
    await t.enterText(find.widgetWithText(TextField, 'Note'), 'Use the new logo');
    await t.tap(find.text('Ask for changes'));
    await t.pumpAndSettle();
    expect(f.sent('decide_approval'), {'p_approval': 'a1', 'p_approve': false, 'p_note': 'Use the new logo'});
  });

  testWidgets('changing a lead sends the version it was read at', (t) async {
    final f = Site();
    await enter(t, f);
    await t.tap(find.text('Divya Krishnan').first);
    await t.pumpAndSettle();
    await t.tap(find.text('Edit'));
    await t.pumpAndSettle();
    await t.enterText(find.widgetWithText(TextField, 'Value in rupees'), '₹2,500.50');
    await t.tap(find.text('Save'));
    await t.pumpAndSettle();
    final s = f.sent('update_lead')!;
    expect((s['p_version'], (s['p_fields'] as Map)['value_minor'], (s['p_fields'] as Map)['phone']), (3, '250050', '98400 12345'));
    expect(find.text('Lead'), findsOneWidget);
  });

  testWidgets('screens hold together with large text', (t) async {
    final f = Site();
    t.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    await enter(t, f);
    for (final tab in ['Leads', 'Approvals', 'Tasks', 'More', 'Home']) {
      await t.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text(tab)));
      await t.pumpAndSettle();
      expect(t.takeException(), null, reason: tab);
    }
  });

  testWidgets('an appointment that has begun can be marked, from the list of those waiting', (t) async {
    final f = Site();
    await enter(t, f);
    await t.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('More')));
    await t.pumpAndSettle();
    await t.tap(find.text('Appointments'));
    await t.pumpAndSettle();
    await t.tap(find.widgetWithText(ChoiceChip, 'Did they come?'));
    await t.pumpAndSettle();
    await t.tap(find.text('Divya Krishnan'));
    await t.pumpAndSettle();
    expect(find.text('Two people'), findsOneWidget);
    expect(find.text('Choose another time'), findsNothing);
    await t.ensureVisible(find.text('They came'));
    await t.tap(find.text('They came'));
    await t.pumpAndSettle();
    expect(f.sent('finish_appointment'), {'p_visit': visit, 'p_came': true, 'p_note': ''});
  });

  const about = (text: 'Divya Krishnan is now your lead', slug: 'kaveri', path: 'modules/crm/$lead', notice: 12);
  testWidgets('a teammate picked with the mention button is told, and only if their name is still there', (t) async {
    final f = Site();
    await enter(t, f);
    await t.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Tasks')));
    await t.pumpAndSettle();
    await t.tap(find.text('Print the brochure'));
    await t.pumpAndSettle();
    await t.scrollUntilVisible(find.text('Added the file Price list.pdf'), 200, scrollable: find.byType(Scrollable).first);
    expect(find.text('Price list.pdf'), findsOneWidget);
    Future<void> mention() async {
      await t.ensureVisible(find.text('Mention someone'));
      await t.tap(find.text('Mention someone'));
      await t.pumpAndSettle();
      expect(find.descendant(of: find.byType(BottomSheet), matching: find.text('Meera Nair')), findsNothing);
      await t.tap(find.text('Arun Kumar'));
      await t.pumpAndSettle();
    }
    await mention();
    await t.tap(find.text('Add comment'));
    await t.pumpAndSettle();
    expect(f.sent('comment_on_task'), {'p_task': 't1', 'p_body': '@Arun Kumar', 'p_mentions': ['u2']});
    await mention();
    await t.enterText(find.widgetWithText(TextField, 'Comment'), 'Never mind');
    await t.tap(find.text('Add comment'));
    await t.pumpAndSettle();
    expect(f.sent('comment_on_task'), {'p_task': 't1', 'p_body': 'Never mind', 'p_mentions': <Object>[]});
  });

  testWidgets('the phone is registered once someone is in, and given up when they log out', (t) async {
    final a = PhoneAlerts(), f = Site()..alerts = a;
    f.choices.kept['company'] = 'kaveri';
    await start(t, f);
    expect((a.registered, f.sent('register_device')), (false, null), reason: 'nothing before signing in');
    await signIn(t);
    expect(f.sent('register_device'), {'p_address': 'fid-of-this-phone', 'p_platform': 'android'});
    await t.tap(find.text('More'));
    await t.pumpAndSettle();
    await t.ensureVisible(find.text('Log out'));
    await t.tap(find.text('Log out'));
    await t.pumpAndSettle();
    expect(a.registered, false);
    expect(f.choices.kept, isEmpty);
  });

  testWidgets('an alert opens what it is about, even when it is tapped before signing in', (t) async {
    final a = PhoneAlerts()..first = about, f = Site()..alerts = a;
    await enter(t, f);
    expect(find.text('Lead'), findsOneWidget);
    expect(f.sent('mark_notifications_read'), {'p_tenant': company, 'p_notification': 12});
  });

  testWidgets('an alert that arrives while the app is open shows a line to tap', (t) async {
    final a = PhoneAlerts(), f = Site()..alerts = a;
    await enter(t, f);
    a.arrive.add(about);
    await t.pumpAndSettle();
    expect(find.text('Divya Krishnan is now your lead'), findsOneWidget);
    await t.tap(find.text('Open'));
    await t.pumpAndSettle();
    expect(find.text('Lead'), findsOneWidget);
  });

  testWidgets('someone who said no is not registered, and is told how to change it', (t) async {
    final a = PhoneAlerts()..says = false, f = Site()..alerts = a;
    f.notices = [{'id': 1, 'text': 'New task for you: Call', 'path': 'tasks', 'read': true, 'at': '2027-01-01T05:00:00Z'}];
    await enter(t, f);
    expect((a.registered, f.sent('register_device')), (false, null));
    await t.tap(find.byTooltip('Notifications'));
    await t.pumpAndSettle();
    expect(find.textContaining('Alerts are off for this app.'), findsOneWidget);
  });
}
