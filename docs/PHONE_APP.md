# The phone app

One Flutter app for Android and iPhone, in `apps/mobile`. It uses the same accounts, companies, roles and plans as the website.

## What it does

Sign in (with the second step), switch company and brand, home, leads, appointments, WhatsApp inbox, tasks, calendar, approvals, post previews, AI Command Center, ad campaigns and advice, call history, reports, notifications, plan and usage, support.

Making an account, resetting a password, paying, designing, video editing and settings open the website.

## How it reaches us

The app talks to our own site only, at `/mobile/…` and `/api/…`. The site passes on a short list of calls (`apps/web/src/lib/phone.ts`) with its own key. The app holds no keys. The database decides what each person may see and do, exactly as for the website.

Every request carries the app's build number. Raise `OLDEST_APP` in `phone.ts` to refuse apps that are too old.

The home page, leads, appointments, tasks, calendar and notifications can be read without a connection, from a copy up to 14 days old. Chats, calls and money are never kept. Logging out removes every copy.

## Build it

Flutter 3.50.4 and the Android SDK. From `apps/mobile`:

```
flutter pub get
flutter analyze
flutter test
flutter build apk --release                                         # talks to ai.vorynto.com
flutter build apk --debug --dart-define=SITE=http://10.0.2.2:3000   # talks to a site on your computer, from the emulator
```

An iPhone build needs a Mac with Xcode, or a cloud build service.

**For every release** raise the number after `+` in `pubspec.yaml` and `appBuild` in `lib/config.dart` together.

## Sign it for Google Play

Without a key, the app is signed for trying out. It installs on a phone, and Google Play refuses it.

1. Make a key: `keytool -genkey -v -keystore upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`
2. Put `upload.jks` in `apps/mobile/android`, with a file `key.properties` beside it holding `storeFile=upload.jks`, `storePassword`, `keyAlias=upload` and `keyPassword`. Git ignores both.
3. Keep a copy of the key and its passwords somewhere safe.
4. `flutter build appbundle --release`, and upload the file to Google Play.

## Turn on alerts

Alerts need a free Firebase project. Until then the app works and has no alerts. Tested against a stand-in only, never with a real project.

1. In the Firebase console, make a project. Google Analytics isn't needed.
2. Add an Android app and an Apple app, both named `com.vorynto.app`.
3. Make `apps/mobile/firebase.json` with the names Firebase shows. They are public, not passwords:

   ```
   {
     "FIREBASE_PROJECT": "", "FIREBASE_SENDER": "",
     "FIREBASE_ANDROID_APP": "", "FIREBASE_ANDROID_KEY": "",
     "FIREBASE_IOS_APP": "", "FIREBASE_IOS_KEY": ""
   }
   ```
4. Build with `--dart-define-from-file=firebase.json`.
5. For iPhone: in Xcode, add the Push Notifications capability. In Apple's developer site, make an APNs key and upload it to Firebase, under Cloud Messaging.
6. In Firebase, Project settings, Service accounts, generate a private key. **This file is a secret.** Set its whole contents as `FIREBASE_SERVICE_ACCOUNT` for the **site**, and deploy.
7. Sign in on a real phone, allow notifications, and have someone else give you a lead. Check that the alert arrives with the app closed, and that tapping it opens the lead. Do this on both kinds of phone before you call it working.

An alert carries the company's name, one sentence and a link. It never carries phone numbers, notes or messages, because Google and Apple pass it on and a locked screen shows it.

## The stores

Both need an account of yours: Google Play (one payment) and the Apple Developer Program (yearly).

**Subscriptions.** Both stores have their own rules for selling digital services inside an app. This app sells nothing: it shows the plan and how much is used, with no prices, no buying and no link to buy. Read the current rules again before you submit, and before anyone adds a price or a payment link:

- [App Store Review Guidelines, section 3.1](https://developer.apple.com/app-store/review/guidelines/#payments)
- [Google Play payments policy](https://support.google.com/googleplay/android-developer/answer/9858738)

You will also need: screenshots from real phones, a description, the privacy address (`https://ai.vorynto.com/privacy-policy`), answers about the data the app handles, a test account for the reviewers, and a way for people to ask for their account to be deleted. `store/icon-512.png` is the icon for Google Play.
