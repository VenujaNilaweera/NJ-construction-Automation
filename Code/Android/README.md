NJ BMS for Android

Build: run build_apk.bat (output apk\NJ-BMS.apk). Raise versionCode in app/build.gradle for every new APK.
Signing key: keystore\ (keep it: updates must use the same key; not in git).
Connection: import AWS
j-phone.njkey once in the app Settings. Never put that file in the APK or in git.
Screens: app/src/main/assets. PC preview: serve this folder and open preview/index.html (?case=trip|offline|setup, ?theme=light).
Drawings: python preview/make_art.py
