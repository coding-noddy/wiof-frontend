# WIOF Trusted Web Activity.
# Android Browser Helper finds some of its components by class name; keep them as they are.
-keep class com.google.androidbrowserhelper.** { *; }
-keep class androidx.browser.** { *; }
# The app's own classes (LauncherActivity, DelegationService, Application) are named in the manifest.
-keep class com.worldisonefamily.app.** { *; }
