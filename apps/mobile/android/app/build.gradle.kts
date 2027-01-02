import groovy.json.JsonSlurper
import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// The key that signs the app for Google Play. It is never in the repository: see docs/PHONE_APP.md.
val signing = Properties().apply { rootProject.file("key.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) } }

// Alerts need Firebase to be known before the app itself has started. The same file fills in the app: see docs/PHONE_APP.md.
val firebase = rootProject.file("../firebase.json").takeIf { it.exists() }?.let { JsonSlurper().parse(it) as Map<*, *> } ?: emptyMap<Any, Any>()

android {
    buildFeatures { resValues = true }
    namespace = "com.vorynto.app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "com.vorynto.app"
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        for ((name, from) in mapOf("google_app_id" to "FIREBASE_ANDROID_APP", "google_api_key" to "FIREBASE_ANDROID_KEY", "gcm_defaultSenderId" to "FIREBASE_SENDER", "project_id" to "FIREBASE_PROJECT")) {
            firebase[from]?.let { resValue("string", name, it.toString()) }
        }
    }

    signingConfigs {
        if (signing.isNotEmpty()) create("play") {
            storeFile = rootProject.file(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("storePassword")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("keyPassword")
        }
    }

    buildTypes {
        release {
            // Without a key the app is signed for trying out only. Google Play refuses such a file.
            signingConfig = signingConfigs.getByName(if (signing.isNotEmpty()) "play" else "debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
