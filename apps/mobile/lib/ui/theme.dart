import 'package:material_ui/material_ui.dart';

/// The colours of the approved design, docs/design-reference/style.css, as in apps/web/src/app/globals.css.
class Tone extends ThemeExtension<Tone> {
  const Tone({required this.sunken, required this.line, required this.muted, required this.link, required this.tint, required this.warn, required this.warnTint, required this.danger, required this.dangerTint});
  final Color sunken, line, muted, link, tint, warn, warnTint, danger, dangerTint;
  static const dark = Tone(sunken: Color(0xff132837), line: Color(0xff284052), muted: Color(0xff9aafbc), link: Color(0xff43dec8), tint: Color(0xff142d37), warn: Color(0xffeabf6b), warnTint: Color(0xff312710), danger: Color(0xfff39a86), dangerTint: Color(0xff35201d));
  static const light = Tone(sunken: Color(0xffeaf3f4), line: Color(0xffd4e2e7), muted: Color(0xff526b7c), link: Color(0xff00736f), tint: Color(0xffdcf5f0), warn: Color(0xff855400), warnTint: Color(0xfffbf1dc), danger: Color(0xffa8321f), dangerTint: Color(0xfffbeae6));
  @override
  Tone copyWith() => this;
  @override
  Tone lerp(Tone? other, double t) => t < .5 || other == null ? this : other;
}

extension Look on BuildContext {
  Tone get tone => Theme.of(this).extension<Tone>()!;
  TextTheme get text => Theme.of(this).textTheme;
  TextStyle get quiet => text.bodyMedium!.copyWith(color: tone.muted);
}

ThemeData theme(Brightness b) {
  final dark = b == Brightness.dark, t = dark ? Tone.dark : Tone.light;
  final bg = Color(dark ? 0xff08131e : 0xfff5f9fa), surface = Color(dark ? 0xff0e1f2e : 0xffffffff), ink = Color(dark ? 0xffedf7f7 : 0xff102c3b), action = Color(dark ? 0xff43dec8 : 0xff007d79), onAction = Color(dark ? 0xff042a2a : 0xffffffff);
  final scheme = ColorScheme.fromSeed(seedColor: action, brightness: b).copyWith(primary: action, onPrimary: onAction, surface: bg, onSurface: ink, onSurfaceVariant: t.muted, error: t.danger, outline: t.line, outlineVariant: t.line, surfaceContainer: surface, surfaceContainerLow: surface, surfaceContainerHigh: surface, surfaceContainerHighest: t.sunken, secondaryContainer: t.tint, onSecondaryContainer: t.link);
  final base = ThemeData(colorScheme: scheme, brightness: b, fontFamily: 'Inter', scaffoldBackgroundColor: bg, extensions: [t]);
  final shape = RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)), edge = OutlineInputBorder(borderRadius: BorderRadius.circular(9), borderSide: BorderSide(color: t.line));
  const press = Size(48, 46), strong = TextStyle(fontFamily: 'Inter', fontWeight: FontWeight.w600, fontSize: 15);
  return base.copyWith(
    textTheme: base.textTheme.copyWith(
      headlineMedium: base.textTheme.headlineMedium!.copyWith(fontSize: 26, fontWeight: FontWeight.w700, letterSpacing: -.9, height: 1.15),
      titleLarge: base.textTheme.titleLarge!.copyWith(fontSize: 18, fontWeight: FontWeight.w700, letterSpacing: -.4),
      titleMedium: base.textTheme.titleMedium!.copyWith(fontSize: 15, fontWeight: FontWeight.w600, letterSpacing: 0),
      bodyLarge: base.textTheme.bodyLarge!.copyWith(fontSize: 15, letterSpacing: 0),
      bodyMedium: base.textTheme.bodyMedium!.copyWith(fontSize: 14, height: 1.45, letterSpacing: 0),
      bodySmall: base.textTheme.bodySmall!.copyWith(fontSize: 12.5, color: t.muted, letterSpacing: 0),
    ),
    appBarTheme: AppBarTheme(backgroundColor: bg, surfaceTintColor: Colors.transparent, centerTitle: false, titleTextStyle: TextStyle(fontFamily: 'Inter', fontWeight: FontWeight.w700, fontSize: 18, letterSpacing: -.4, color: ink)),
    filledButtonTheme: FilledButtonThemeData(style: FilledButton.styleFrom(shape: shape, minimumSize: press, textStyle: strong)),
    outlinedButtonTheme: OutlinedButtonThemeData(style: OutlinedButton.styleFrom(shape: shape, minimumSize: press, foregroundColor: ink, side: BorderSide(color: t.line), textStyle: strong)),
    textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(shape: shape, minimumSize: press, foregroundColor: t.link, textStyle: strong)),
    inputDecorationTheme: InputDecorationThemeData(filled: true, fillColor: bg, border: edge, enabledBorder: edge, contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14), helperMaxLines: 3, errorMaxLines: 3),
    chipTheme: base.chipTheme.copyWith(backgroundColor: surface, selectedColor: t.tint, side: BorderSide(color: t.line), shape: shape, labelStyle: TextStyle(fontFamily: 'Inter', fontSize: 14, color: ink), showCheckmark: false),
    navigationBarTheme: NavigationBarThemeData(backgroundColor: surface, indicatorColor: t.tint, surfaceTintColor: Colors.transparent),
    bottomSheetTheme: BottomSheetThemeData(backgroundColor: surface, surfaceTintColor: Colors.transparent, showDragHandle: true),
    dividerTheme: DividerThemeData(color: t.line, space: 1, thickness: 1),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating),
  );
}
