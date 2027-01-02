import 'package:intl/intl.dart';

// Days and times are India time everywhere, as on the website. India has no daylight saving.
const _india = Duration(hours: 5, minutes: 30);
DateTime india(DateTime t) => t.toUtc().add(_india);
DateTime at(Object t) => DateTime.parse(t as String);
String today([DateTime? now]) => india(now ?? DateTime.now()).toIso8601String().substring(0, 10);
String addDays(String day, int n) => DateTime.parse('${day}T00:00:00Z').add(Duration(days: n)).toIso8601String().substring(0, 10);

/// The moment an Indian clock shows this date and time.
String fromIndia(DateTime d) => DateTime.utc(d.year, d.month, d.day, d.hour, d.minute).subtract(_india).toIso8601String();
String dateTime(Object? t) => t == null ? '–' : DateFormat('d MMM y, h:mm a').format(india(at(t))).replaceAll('AM', 'am').replaceAll('PM', 'pm');
String clock(Object t) => DateFormat('h:mm a').format(india(at(t))).toLowerCase();
String dayName(String day) => DateFormat('EEEE, d MMMM').format(DateTime.parse(day));
String shortDay(String day) => DateFormat('d MMM y').format(DateTime.parse(day));
String date(Object? t) => t == null ? '–' : DateFormat('d MMM y').format(india(at(t)));
final _n = NumberFormat.decimalPattern('en_IN');
String number(num n) => _n.format(n);
String fileSize(int bytes) => bytes >= 1048576 ? '${(bytes / 1048576).toStringAsFixed(1)} MB' : '${(bytes / 1024).round().clamp(1, 1024)} KB';
String money(num paise) => NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: paise % 100 == 0 ? 0 : 2).format(paise / 100);
String quantity(num n, String? unit) => unit != 'MB' ? number(n) : n >= 1024 ? '${number((n / 102.4).round() / 10)} GB' : '${number(n)} MB';
String humanize(String s) => s.isEmpty ? s : s[0].toUpperCase() + s.substring(1).replaceAll(RegExp('[._]'), ' ');

/// How a due day reads next to a task, and whether it is late.
({String text, bool late})? due(String? day, [String? now]) {
  if (day == null) return null;
  final t = now ?? today(), n = DateTime.parse('${day}T00:00:00Z').difference(DateTime.parse('${t}T00:00:00Z')).inDays;
  return (text: switch (n) { 0 => 'Today', 1 => 'Tomorrow', -1 => 'Yesterday', _ => day.substring(0, 4) == t.substring(0, 4) ? DateFormat('d MMM').format(DateTime.parse(day)) : shortDay(day) }, late: n < 0);
}

/// "₹2,50,000.50" in paise. Null when empty; a [FormatException] when it isn't an amount.
String? toPaise(String v) {
  final t = v.replaceAll(RegExp(r'₹|rs\.?|inr|,|\s', caseSensitive: false), '');
  if (t.isEmpty) return null;
  final m = RegExp(r'^(\d{1,12})(?:\.(\d{1,2}))?$').firstMatch(t);
  if (m == null) throw const FormatException('Enter the value as an amount in rupees, such as 25000.');
  return '${int.parse(m[1]!) * 100 + int.parse((m[2] ?? '').padRight(2, '0'))}';
}

String change(num now, num before) {
  if (now == before) return 'Same as before';
  if (before == 0) return 'None before';
  final p = ((now - before).abs() / before * 100).round();
  return '${now > before ? 'Up' : 'Down'} ${p > 0 ? '$p%' : 'less than 1%'}';
}

const sources = {'form': 'Enquiry form', 'phone': 'Phone call', 'whatsapp': 'WhatsApp', 'walk_in': 'Walk-in', 'referral': 'Referral', 'website': 'Website', 'social': 'Social media', 'meta_ads': 'Meta ads', 'google_ads': 'Google ads', 'event': 'Event', 'other': 'Other'};
const consents = {'unknown': 'Not asked', 'granted': 'Agreed to be contacted', 'declined': 'Asked not to be contacted'};
const contacts = {'call': 'Called', 'whatsapp': 'Sent a WhatsApp message', 'email': 'Emailed', 'meeting': 'Met', 'note': 'Note only'};
String heat(int score) => score >= 70 ? 'Hot' : score >= 40 ? 'Warm' : 'Cold';
const places = {'visit': 'They come to you', 'phone': 'You call them', 'video': 'Video call', 'customer': 'You go to them'};

/// How an appointment stands. One that has begun waits for someone to say how it went.
({String text, bool ask}) visitState(String status, String starts, [DateTime? now]) => switch (status) {
  'booked' => at(starts).isAfter(now ?? DateTime.now()) ? (text: 'Booked', ask: false) : (text: 'Did they come?', ask: true),
  'came' => (text: 'Came', ask: false), 'missed' => (text: 'Didn’t come', ask: false), _ => (text: 'Cancelled', ask: false),
};
const taskStatus = {'todo': 'To do', 'doing': 'In progress', 'done': 'Done'};
const priorities = {'low': 'Low', 'normal': 'Normal', 'high': 'High'};
const repeats = {'none': 'Doesn’t repeat', 'daily': 'Every day', 'weekly': 'Every week', 'monthly': 'Every month'};
const postStatus = {'generating': 'Being written', 'posted': 'Posted', 'skipped': 'Not posted', 'failed': 'Didn’t work', 'draft': 'Draft', 'in_review': 'In review', 'changes_requested': 'Changes requested', 'approved': 'Approved', 'rejected': 'Changes requested', 'cancelled': 'Cancelled', 'archived': 'Archived', 'pending': 'Waiting'};
const adStatus = {'writing': 'Being written', 'draft': 'Draft', 'in_review': 'In review', 'changes_requested': 'Changes requested', 'approved': 'Ready to set up', 'live': 'Running', 'ended': 'Ended', 'archived': 'Archived'};
const adPlaces = {'meta_ads': 'Meta Ads Manager', 'google_ads': 'Google Ads'};
const commandStatus = {'planning': 'Planning', 'ready': 'Waiting for you', 'done': 'Done', 'failed': 'Didn’t finish', 'cancelled': 'Cancelled'};
const stepKinds = {'poster': 'Poster', 'post': 'Social post', 'task': 'Task', 'calendar': 'Calendar entry', 'site_check': 'Website check'};
const outcomes = {'completed': 'Finished', 'person': 'Wants a person', 'stop': 'Don’t call again', 'hung_up': 'Hung up', 'too_long': 'Ran out of time'};
const ticketStatus = {'open': 'With our team', 'waiting': 'Waiting for you', 'solved': 'Solved', 'closed': 'Closed'};
const ticketKinds = {'question': 'A question', 'problem': 'Something isn’t working', 'billing': 'Billing or payment', 'account': 'My account or team', 'idea': 'An idea'};
const chatModes = {'ai': 'Assistant answers', 'assist': 'Assistant drafts', 'human': 'People only'};
const chatReasons = {'asked': 'They asked for a person', 'unsure': 'The assistant wasn’t sure of the answer', 'no_ai': 'The assistant couldn’t write a reply', 'failed': 'The assistant’s reply failed', 'media': 'They sent something the assistant can’t read', 'late': 'This message arrived late', 'opted_out': 'They said STOP earlier and have now written again', 'limit': 'Your plan’s conversations are used up', 'not_sent': 'A message didn’t reach them'};
const sent = {'queued': 'waiting to be sent', 'sending': 'sending', 'sent': 'sent', 'delivered': 'delivered', 'read': 'read', 'failed': 'not delivered'};
const kindOfMessage = {'image': 'A picture', 'video': 'A video', 'audio': 'A voice message', 'document': 'A document', 'sticker': 'A sticker', 'location': 'A location', 'contacts': 'A contact'};
