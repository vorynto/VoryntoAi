/// The website this app belongs to. It is the only address the app talks to. Another one can be chosen when building: --dart-define=SITE=http://10.0.2.2:3000
const site = String.fromEnvironment('SITE', defaultValue: 'https://ai.vorynto.com');

/// Raise with every release, together with the number in pubspec.yaml. The website can refuse apps that are too old.
const appBuild = 2;
const appHeaders = {'x-app-build': '$appBuild'};

/// Which Firebase project carries the alerts. These names are public, and are filled in from firebase.json when building: see docs/PHONE_APP.md. Without them the app works, and has no alerts.
const firebaseProject = String.fromEnvironment('FIREBASE_PROJECT'), firebaseSender = String.fromEnvironment('FIREBASE_SENDER');
const firebaseAndroid = (app: String.fromEnvironment('FIREBASE_ANDROID_APP'), key: String.fromEnvironment('FIREBASE_ANDROID_KEY'));
const firebaseIos = (app: String.fromEnvironment('FIREBASE_IOS_APP'), key: String.fromEnvironment('FIREBASE_IOS_KEY'));
