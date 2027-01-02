import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderListenable;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../data/api.dart';
import '../data/words.dart';
import '../data/workspace.dart';
import 'theme.dart';

/// A titled card, like the website's panels.
class Panel extends StatelessWidget {
  const Panel({super.key, this.title, this.note, this.action, required this.children});
  final String? title, note;
  final Widget? action;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: Material(
      color: Theme.of(context).colorScheme.surfaceContainer,
      shape: RoundedRectangleBorder(side: BorderSide(color: context.tone.line), borderRadius: BorderRadius.circular(15)),
      clipBehavior: Clip.antiAlias,
      child: Container(
        width: double.infinity,
        padding: title == null && children.length == 1 || title == null && children.any((c) => c is Divider) ? const EdgeInsets.symmetric(horizontal: 16, vertical: 5) : const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (title != null) Row(children: [Expanded(child: Semantics(header: true, child: Text(title!, style: context.text.titleLarge))), ?action]),
          if (note != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text(note!, style: context.quiet)),
          if (title != null) const SizedBox(height: 12),
          ...children,
        ]),
      ),
    ),
  );
}

enum Mood { plain, good, warn, bad }

class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.mood = Mood.plain});
  final String label;
  final Mood mood;
  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    final (bg, fg) = switch (mood) { Mood.plain => (t.sunken, t.muted), Mood.good => (t.tint, t.link), Mood.warn => (t.warnTint, t.warn), Mood.bad => (t.dangerTint, t.danger) };
    return Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)), child: Text(label, style: TextStyle(color: fg, fontSize: 12.5, fontWeight: FontWeight.w600)));
  }
}

Mood moodOf(String status) => switch (status) { 'approved' || 'posted' || 'live' || 'done' || 'solved' || 'won' || 'completed' => Mood.good, 'in_review' || 'changes_requested' || 'waiting' || 'ready' || 'pending' || 'doing' || 'person' => Mood.warn, 'rejected' || 'failed' || 'lost' || 'stop' => Mood.bad, _ => Mood.plain };

class Notice extends StatelessWidget {
  const Notice(this.text, {super.key, this.mood = Mood.plain, this.icon = Icons.info_outline});
  final String text;
  final Mood mood;
  final IconData icon;
  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    final (bg, fg) = switch (mood) { Mood.warn => (t.warnTint, t.warn), Mood.bad => (t.dangerTint, t.danger), _ => (t.tint, t.link) };
    return Container(width: double.infinity, margin: const EdgeInsets.only(bottom: 14), padding: const EdgeInsets.all(13), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(11)), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(icon, size: 19, color: fg), const SizedBox(width: 10), Expanded(child: Text(text, style: context.text.bodyMedium))]));
  }
}

class Empty extends StatelessWidget {
  const Empty(this.title, this.text, {super.key});
  final String title, text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 26, horizontal: 12),
    child: Center(child: Column(children: [Text(title, style: context.text.titleMedium, textAlign: TextAlign.center), const SizedBox(height: 5), Text(text, style: context.quiet, textAlign: TextAlign.center)])),
  );
}

/// A row that opens something.
class Item extends StatelessWidget {
  const Item({super.key, required this.title, this.sub, this.end, this.onTap, this.strong = true, this.late = false});
  final String title;
  final String? sub;
  final Widget? end;
  final VoidCallback? onTap;
  final bool strong, late;
  @override
  Widget build(BuildContext context) => InkWell(
    onTap: onTap,
    borderRadius: BorderRadius.circular(9),
    child: ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 50),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 9),
        child: Row(children: [
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text(title, style: context.text.titleMedium!.copyWith(fontWeight: strong ? FontWeight.w600 : FontWeight.w400)),
            if (sub != null && sub!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 2), child: Text(sub!, maxLines: 3, overflow: TextOverflow.ellipsis, style: context.quiet.copyWith(color: late ? context.tone.danger : null))),
          ])),
          if (end != null) Padding(padding: const EdgeInsets.only(left: 10), child: end),
          if (onTap != null && end == null) Icon(Icons.chevron_right, color: context.tone.muted, size: 20),
        ]),
      ),
    ),
  );
}

List<Widget> ruled(Iterable<Widget> items) => [for (final (i, w) in items.indexed) ...[if (i > 0) const Divider(), w]];

class Fact extends StatelessWidget {
  const Fact(this.name, this.value, {super.key, this.mood = Mood.plain});
  final String name;
  final String? value;
  final Mood mood;
  @override
  Widget build(BuildContext context) => value == null || value!.isEmpty ? const SizedBox.shrink() : Padding(
    padding: const EdgeInsets.only(bottom: 11),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [SizedBox(width: 112, child: Text(name, style: context.quiet)), Expanded(child: SelectableText(value!, style: context.text.bodyMedium!.copyWith(color: mood == Mood.bad ? context.tone.danger : null)))]),
  );
}

class Use extends StatelessWidget {
  const Use(this.e, {super.key});
  final Rec e;
  @override
  Widget build(BuildContext context) {
    final used = e['consumed'] as num? ?? 0, limit = e['limit_value'] as num? ?? 0, all = e['is_unlimited'] == true, unit = e['unit'] as String?, full = !all && limit > 0 && used >= limit;
    final text = e['has_access'] != true ? 'Not in your plan' : all ? '${quantity(used, unit)} used, no limit' : '${quantity(used, unit)} of ${quantity(limit, unit)}';
    return Padding(padding: const EdgeInsets.symmetric(vertical: 7), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(children: [Expanded(child: Text(e['name'] as String)), const SizedBox(width: 10), Text(text, style: context.quiet)]),
      if (!all && e['has_access'] == true) Padding(padding: const EdgeInsets.only(top: 7), child: ExcludeSemantics(child: ClipRRect(borderRadius: BorderRadius.circular(9), child: LinearProgressIndicator(value: limit == 0 ? 0 : (used / limit).clamp(0, 1).toDouble(), minHeight: 7, color: full ? context.tone.danger : null, backgroundColor: context.tone.sunken)))),
    ]));
  }
}

/// Shows something once it arrives, can be pulled down to refresh, and says plainly when it's an older copy or couldn't be read.
class Showing<T> extends ConsumerWidget {
  const Showing({super.key, required this.of, required this.again, required this.builder});
  final ProviderListenable<AsyncValue<Seen<T>>> of;
  final VoidCallback again;
  final List<Widget> Function(T value) builder;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final v = ref.watch(of);
    final list = switch (v) {
      AsyncValue(:final value?) => [
        if (v.hasError && !v.isLoading) Notice(friendly(v.error!), mood: Mood.warn, icon: Icons.cloud_off),
        if (value.kept != null) Notice('You’re offline. This is from ${dateTime(value.kept!.toIso8601String())}.', mood: Mood.warn, icon: Icons.cloud_off),
        ...builder(value.value),
      ],
      AsyncError(:final error) => [const SizedBox(height: 60), Empty('This couldn’t be opened', friendly(error)), Center(child: OutlinedButton(onPressed: again, child: const Text('Try again')))],
      _ => [const SizedBox(height: 120), const Center(child: CircularProgressIndicator(semanticsLabel: 'Loading'))],
    };
    return RefreshIndicator(
      onRefresh: () async {
        again();
        await Future<void>.delayed(const Duration(milliseconds: 600));
      },
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 28), physics: const AlwaysScrollableScrollPhysics(), keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, children: list),
    );
  }
}

void say(BuildContext context, String text) {
  if (!context.mounted) return;
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
}

/// A button that does one thing, can't be pressed twice, and says how it went.
class Act extends StatefulWidget {
  const Act(this.label, this.run, {super.key, this.done, this.kind = Kind.main, this.icon, this.sure});
  final String label;
  final Future<void> Function() run;
  final String? done;
  final Kind kind;
  final IconData? icon;

  /// Asked first, when it can't be undone.
  final String? sure;
  @override
  State<Act> createState() => _ActState();
}

enum Kind { main, second, quiet }

class _ActState extends State<Act> {
  bool busy = false;
  Future<void> _go() async {
    if (widget.sure != null) {
      final yes = await showDialog<bool>(context: context, builder: (c) => AlertDialog(content: Text(widget.sure!), actions: [TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(c, true), child: Text(widget.label))]));
      if (yes != true || !mounted) return;
    }
    FocusScope.of(context).unfocus();
    setState(() => busy = true);
    try {
      await widget.run();
      if (mounted && widget.done != null) say(context, widget.done!);
    } catch (e) {
      if (mounted) say(context, friendly(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final inner = busy ? const SizedBox(width: 19, height: 19, child: CircularProgressIndicator(strokeWidth: 2.4, semanticsLabel: 'Working')) : widget.icon == null ? Text(widget.label) : Row(mainAxisSize: MainAxisSize.min, children: [Icon(widget.icon, size: 19), const SizedBox(width: 7), Flexible(child: Text(widget.label))]);
    final press = busy ? null : _go;
    return switch (widget.kind) { Kind.main => FilledButton(onPressed: press, child: inner), Kind.second => OutlinedButton(onPressed: press, child: inner), Kind.quiet => TextButton(onPressed: press, child: inner) };
  }
}

/// A box for typing, with its name above it.
class Write extends StatelessWidget {
  const Write(this.label, this.box, {super.key, this.lines = 1, this.max, this.hint, this.type, this.secret = false, this.fill, this.onDone});
  final String label;
  final TextEditingController box;
  final int lines;
  final int? max;
  final String? hint;
  final TextInputType? type;
  final bool secret;
  final List<String>? fill;
  final VoidCallback? onDone;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: TextField(controller: box, minLines: lines, maxLines: secret ? 1 : lines == 1 ? 1 : lines + 4, obscureText: secret, keyboardType: type, autofillHints: fill, autocorrect: !secret && type != TextInputType.emailAddress, inputFormatters: [if (max != null) LengthLimitingTextInputFormatter(max)], textCapitalization: type == null && !secret ? TextCapitalization.sentences : TextCapitalization.none, onSubmitted: onDone == null ? null : (_) => onDone!(), decoration: InputDecoration(labelText: label, helperText: hint, alignLabelWithHint: lines > 1)),
  );
}

class Pick extends StatelessWidget {
  const Pick(this.label, this.value, this.options, this.onPick, {super.key, this.none});
  final String label;
  final String? value, none;
  final Map<String, String> options;
  final ValueChanged<String?> onPick;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: DropdownButtonFormField<String?>(key: ValueKey('$label$value'), initialValue: options.containsKey(value) ? value : null, isExpanded: true, decoration: InputDecoration(labelText: label), items: [if (none != null) DropdownMenuItem(value: null, child: Text(none!)), for (final e in options.entries) DropdownMenuItem(value: e.key, child: Text(e.value, overflow: TextOverflow.ellipsis))], onChanged: onPick),
  );
}

/// Chips for choosing one of a few views.
class Views extends StatelessWidget {
  const Views(this.value, this.options, this.onPick, {super.key});
  final String value;
  final Map<String, String> options;
  final ValueChanged<String> onPick;
  @override
  Widget build(BuildContext context) => SizedBox(height: 48, child: ListView(scrollDirection: Axis.horizontal, children: [for (final e in options.entries) Padding(padding: const EdgeInsets.only(right: 7), child: ChoiceChip(label: Text(e.value, style: value == e.key ? TextStyle(color: context.tone.link, fontWeight: FontWeight.w600) : null), side: value == e.key ? BorderSide(color: context.tone.link) : null, selected: value == e.key, onSelected: (_) => onPick(e.key)))]));
}

/// A form that slides up. Closes itself when [Act] inside calls Navigator.pop.
Future<T?> sheet<T>(BuildContext context, String title, Widget child) => showModalBottomSheet<T>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  builder: (c) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(c).bottom), child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(18, 0, 18, 22), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [Semantics(header: true, child: Text(title, style: c.text.titleLarge)), const SizedBox(height: 16), child]))),
);

/// Date and time by an Indian clock.
Future<DateTime?> pickTime(BuildContext context, {DateTime? from}) async {
  final now = india(DateTime.now()), start = from ?? DateTime(now.year, now.month, now.day, now.hour + 1);
  final d = await showDatePicker(context: context, initialDate: start, firstDate: DateTime(now.year, now.month, now.day), lastDate: DateTime(now.year + 2));
  if (d == null || !context.mounted) return null;
  final t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: start.hour, minute: start.minute), helpText: 'India time');
  return t == null ? null : DateTime(d.year, d.month, d.day, t.hour, t.minute);
}

class Picture extends ConsumerWidget {
  const Picture(this.path, this.label, {super.key, this.height = 320});
  final String path, label;
  final double height;
  @override
  Widget build(BuildContext context, WidgetRef ref) => Container(
    constraints: BoxConstraints(maxHeight: height, minHeight: 90),
    width: double.infinity,
    alignment: Alignment.center,
    decoration: BoxDecoration(color: context.tone.sunken, borderRadius: BorderRadius.circular(11)),
    padding: const EdgeInsets.all(10),
    child: switch (ref.watch(pictureProvider(path))) {
      AsyncData(:final value) => Image.memory(value, fit: BoxFit.contain, semanticLabel: label),
      AsyncError() => Text('The picture couldn’t be shown', style: context.quiet),
      _ => const CircularProgressIndicator(semanticsLabel: 'Loading the picture'),
    },
  );
}

/// Opens something outside the app: a call, WhatsApp, an email or a website page.
Future<void> open(BuildContext context, String address) async {
  final ok = await launchUrl(Uri.parse(address), mode: LaunchMode.externalApplication).catchError((_) => false);
  if (!ok && context.mounted) say(context, 'Nothing on this phone can open that.');
}

Future<void> openSite(BuildContext context, String path) => open(context, '$site$path');

/// Chooses the brand every list is narrowed to.
class BrandButton extends ConsumerWidget {
  const BrandButton({super.key, required this.pick});
  final ValueChanged<String?> pick;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final w = ref.watch(workspaceProvider).value, b = ref.watch(brandProvider);
    if (w == null || w.brands.length < 2) return const SizedBox.shrink();
    final name = w.brands.where((x) => x['id'] == b).firstOrNull?['name'] as String? ?? 'All brands';
    return PopupMenuButton<String>(
      tooltip: 'Choose a brand',
      onSelected: (v) => pick(v.isEmpty ? null : v),
      itemBuilder: (_) => [const PopupMenuItem(value: '', child: Text('All brands')), for (final x in w.brands) PopupMenuItem(value: x['id'] as String, child: Text(x['name'] as String))],
      child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12), child: Row(mainAxisSize: MainAxisSize.min, children: [ConstrainedBox(constraints: const BoxConstraints(maxWidth: 120), child: Text(name, overflow: TextOverflow.ellipsis, style: TextStyle(color: context.tone.link, fontWeight: FontWeight.w600))), Icon(Icons.arrow_drop_down, color: context.tone.link)])),
    );
  }
}
