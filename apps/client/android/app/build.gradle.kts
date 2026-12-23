import java.util.Properties
import java.io.FileInputStream

plugins {
	id("com.android.application")
	// START: FlutterFire Configuration
	id("com.google.gms.google-services")
	// END: FlutterFire Configuration
	id("kotlin-android")
	// The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
	id("dev.flutter.flutter-gradle-plugin")
}

val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("key.properties")
if (keystorePropertiesFile.exists()) {
	keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}

android {
	namespace = "com.gestion.v1"
	// Play Console: updates requieren target API 36 (Android 16) desde 31 ago 2026.
	// No usar flutter.targetSdkVersion si el SDK de Flutter todavía defaulta a 35.
	compileSdk = 36
	ndkVersion = "27.0.12077973"

	compileOptions {
		sourceCompatibility = JavaVersion.VERSION_11
		targetCompatibility = JavaVersion.VERSION_11
	}

	kotlinOptions {
		jvmTarget = JavaVersion.VERSION_11.toString()
	}

	defaultConfig {
		applicationId = "com.gestion.v1"
		// Play Integrity / protección automática exige minSdk >= 24.
		minSdk = 24
		targetSdk = 36
		versionCode = flutter.versionCode
		versionName = flutter.versionName
	}

	signingConfigs {
		create("release") {
			keyAlias = keystoreProperties["keyAlias"] as String
			keyPassword = keystoreProperties["keyPassword"] as String
			storeFile = rootProject.file(keystoreProperties["storeFile"] as String)
			storePassword = keystoreProperties["storePassword"] as String
		}
	}

	buildTypes {
		release {
			signingConfig = signingConfigs.getByName("release")
			ndk {
				debugSymbolLevel = "SYMBOL_TABLE"
			}
		}
	}
}

flutter {
	source = "../.."
}
