# App Update Workflow Guide

## Making Changes After Publishing

You can continue making changes to your app even after it's published! Here's how:

## 1. Make Your Code Changes

Edit your code as needed. No need to recreate the EAS project - it's already linked.

## 2. Update Version Numbers

**IMPORTANT:** You must update version numbers for each new build.

### Current Version
- **Version:** `1.0.1`
- **iOS Build Number:** `2`
- **Android Version Code:** `2`

### Version Numbering Rules

#### For Bug Fixes (Patch Updates)
- Version: `1.0.1` → `1.0.2`
- iOS Build: `2` → `3`
- Android Version Code: `2` → `3`

#### For New Features (Minor Updates)
- Version: `1.0.1` → `1.1.0`
- iOS Build: `2` → `3`
- Android Version Code: `2` → `3`

#### For Major Changes (Major Updates)
- Version: `1.0.1` → `2.0.0`
- iOS Build: `2` → `3`
- Android Version Code: `2` → `3`

### How to Update

Edit `app.json`:
```json
{
  "expo": {
    "version": "1.0.2",  // Update this
    "ios": {
      "buildNumber": "3"  // Increment this
    },
    "android": {
      "versionCode": 3  // Increment this
    }
  }
}
```

## 3. Build New Version

After making changes and updating version numbers:

```bash
# Build for iOS
eas build --platform ios --profile production

# Build for Android
eas build --platform android --profile production

# Build for both platforms
eas build --platform all --profile production
```

## 4. Submit to App Stores

After the build completes successfully:

```bash
# Submit to App Store (iOS)
eas submit --platform ios

# Submit to Play Store (Android)
eas submit --platform android

# Submit to both
eas submit --platform all
```

## Quick Update Checklist

- [ ] Make code changes
- [ ] Update `version` in `app.json`
- [ ] Increment `ios.buildNumber` in `app.json`
- [ ] Increment `android.versionCode` in `app.json`
- [ ] Test changes locally
- [ ] Run `eas build --platform all --profile production`
- [ ] Wait for build to complete
- [ ] Run `eas submit --platform all`
- [ ] Monitor submission status in App Store Connect / Play Console

## Testing Before Publishing

You can test builds before submitting:

```bash
# Create a preview build (for internal testing)
eas build --platform ios --profile preview

# Or use development build
eas build --platform ios --profile development
```

## Notes

- **EAS Project ID** stays the same - you don't need to recreate it
- **Version numbers** must always increase (never decrease)
- **Build numbers** must always increase (never decrease)
- App Store/Play Store will automatically notify users of updates
- Users can update through the App Store/Play Store

## Common Commands

```bash
# Check your EAS project status
eas project:info

# View your builds
eas build:list

# View build details
eas build:view [BUILD_ID]

# Check submission status
eas submit:list
```


