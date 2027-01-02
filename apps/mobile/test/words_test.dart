import 'package:flutter_test/flutter_test.dart';
import 'package:vorynto_ai/data/store.dart';
import 'package:vorynto_ai/data/words.dart';
import 'package:vorynto_ai/screens/command.dart';
import 'package:vorynto_ai/screens/results.dart';
import 'package:vorynto_ai/screens/talk.dart';
import 'package:vorynto_ai/screens/tasks.dart';

void main() {
  test('days and times are India time, whatever the phone is set to', () {
    expect(today(DateTime.utc(2027, 1, 1, 19)), '2027-01-02');
    expect(dateTime('2027-01-01T19:00:00Z'), '2 Jan 2027, 12:30 am');
    expect(fromIndia(DateTime(2027, 1, 2, 0, 30)), '2027-01-01T19:00:00.000Z');
    expect(addDays('2027-01-31', 1), '2027-02-01');
  });
  test('money and amounts', () {
    expect(money(25000050), '₹2,50,000.50');
    expect(money(2400000), '₹24,000');
    expect(toPaise('₹2,50,000.5'), '25000050');
    expect(toPaise('Rs. 99'), '9900');
    expect(toPaise(' '), null);
    for (final bad in ['12.345', '-5', 'ten', '1e5']) {
      expect(() => toPaise(bad), throwsFormatException, reason: bad);
    }
  });
  test('due days and changes', () {
    expect(due('2027-01-02', '2027-01-02'), (text: 'Today', late: false));
    expect(due('2027-01-01', '2027-01-02'), (text: 'Yesterday', late: true));
    expect(due('2026-12-20', '2027-01-02'), (text: '20 Dec 2026', late: true));
    expect(due(null), null);
    expect(change(3, 0), 'None before');
    expect(change(3, 2), 'Up 50%');
    expect(change(1, 2), 'Down 50%');
  });
  test('an appointment asks how it went only once it has begun', () {
    final now = DateTime.utc(2027, 1, 5, 5);
    expect(visitState('booked', '2027-01-05T05:01:00Z', now), (text: 'Booked', ask: false));
    expect(visitState('booked', '2027-01-05T05:00:00Z', now), (text: 'Did they come?', ask: true));
    expect(visitState('missed', '2027-01-05T04:00:00Z', now).ask, false);
  });
  test('only what people need on the road is kept on the phone', () {
    for (final yes in ['home/a/all', 'lead/1', 'leads/a/all/', 'task/1', 'calendar/a/all/2027-01']) {
      expect(Copies.may(yes), true, reason: yes);
    }
    for (final no in ['chat', 'chats', 'calls', 'call', 'subscription', 'report', 'campaign', 'search', 'ticket', 'approvals']) {
      expect(Copies.may(no), false, reason: no);
    }
  });
  test('a page of the website opens its screen here, and the rest open the website', () {
    const id = '06de1790-2592-4097-af6a-0320f2a7f570';
    expect(screenFor('modules/crm/$id'), '/leads/$id');
    expect(screenFor('modules/crm/appointments/$id'), '/visits/$id');
    expect(screenFor('modules/whatsapp/$id'), '/inbox/$id');
    expect(screenFor('tasks/$id'), '/tasks/$id');
    expect(screenFor('approvals'), '/approvals');
    expect(screenFor('billing'), '/plan');
    for (final web in ['modules/crm/import', 'modules/crm/appointments', 'modules/whatsapp/settings', 'modules/video/$id', 'settings', '', 'tasks/../billing']) {
      expect(screenFor(web), null, reason: web);
    }
  });
  test('the chart groups long periods by week and loses nobody', () {
    final days = [for (var i = 0; i < 90; i++) <String, dynamic>{'day': addDays('2027-01-01', i), 'leads': i % 3}];
    expect(bars(days.take(30).toList()).length, 30);
    final weeks = bars(days);
    expect(weeks.length, 13);
    expect(weeks.fold(0, (n, b) => n + b.leads), days.fold(0, (n, d) => n + (d['leads']! as int)));
    expect(weeks.last.to, days.last['day']);
  });
  test('calendar puts things on the Indian day, in order', () {
    final e = eventsOf({
      'plans': [{'id': '1', 'title': 'Pongal', 'kind': 'festival', 'from_day': '2027-01-14', 'to_day': '2027-01-17'}],
      'posts': [{'id': '2', 'title': 'Brew', 'status': 'approved', 'scheduled_at': '2027-01-01T20:00:00Z'}],
      'tasks': [{'id': '3', 'title': 'Call', 'status': 'todo', 'due_day': '2027-01-01'}], 'leads': null,
    });
    expect([for (final x in e) (x.day, x.title)], [('2027-01-01', 'Call'), ('2027-01-02', 'Brew'), ('2027-01-14', 'Pongal')]);
  });
  test('advice and steps read as sentences', () {
    expect(advice({'code': 'dear', 'cost': 21500, 'target': 15000}, 'meta_ads')!.$1, startsWith('Results cost ₹215 each, against the ₹150 you wanted.'));
    expect(advice({'code': 'something new'}, 'meta_ads'), null);
    expect(stepWords({'kind': 'task', 'details': {'due': '2027-01-14', 'details': 'Ring twice'}}), 'Due Thursday, 14 January\nRing twice');
    expect(stepWords({'kind': 'post', 'details': {'brief': {'message': 'Fresh coffee'}}}), 'Fresh coffee\nNo date yet');
  });
}
