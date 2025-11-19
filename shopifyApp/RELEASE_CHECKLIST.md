# FaceShine Mobile App - Release Readiness Checklist

## ✅ Completed Features

- [x] Guest browsing enabled
- [x] Two-way account sync (app ↔ Shopify store)
- [x] Checkout functionality working
- [x] Account page with login/signup prompts
- [x] Back button navigation fixed
- [x] Homepage performance optimized (lazy loading)
- [x] Wishlist sync endpoint
- [x] Loyalty ledger endpoint
- [x] Progressive data loading
- [x] No hardcoded Shopify tokens (all via backend)

---

## 🔴 Critical (Must Fix Before Release)

### 1. Security & Token Management
- [ ] **Verify no Shopify tokens in app bundle** - ✅ Already done (all via backend)
- [ ] **Add environment variable validation** - Ensure backend has all required tokens
- [ ] **Review API rate limiting** - Confirm backend has proper rate limits
- [ ] **Test token expiration handling** - What happens when tokens expire?

### 2. App Configuration
- [ ] **Update EAS project ID** in `eas.json` (line 54: `"projectId": "your-project-id"`)
- [ ] **Update app version** in `app.json` (currently 1.0.0)
- [ ] **Set proper bundle identifiers**:
  - iOS: `com.faceshine.app` ✅
  - Android: `com.faceshine.app` ✅
- [ ] **Add app icons and splash screens** - Verify all sizes are present
- [ ] **Configure deep linking** - Test `faceshine://` scheme works

### 3. Authentication & Session Management
- [ ] **Test token refresh flow** - Implement if tokens expire
- [ ] **Test logout on all screens** - Ensure it works everywhere
- [ ] **Test session persistence** - App should remember login after restart
- [ ] **Test Shopify SSO** - If using Shopify login, test integration

### 4. Checkout & Payments
- [ ] **End-to-end checkout test** - Complete a real purchase
- [ ] **Test with multiple products** - Cart with 5+ items
- [ ] **Test variant selection** - Products with multiple variants
- [ ] **Test checkout error handling** - Network failures, invalid items
- [ ] **Verify checkout URL generation** - All variant IDs correct

---

## 🟡 Important (Should Fix Before Release)

### 5. Loyalty Program
- [ ] **Test points redemption** - Create Shopify discount codes
- [ ] **Test points accrual** - Verify points are awarded on orders
- [ ] **Test loyalty tiers** - Verify tier calculations
- [ ] **Add redemption error messages** - User-friendly error handling

### 6. Error Handling & User Feedback
- [ ] **Add error boundaries** - Catch React errors gracefully
- [ ] **Improve network error messages** - User-friendly messages
- [ ] **Add loading states** - All async operations show loading
- [ ] **Add empty states** - Empty cart, wishlist, orders, etc.
- [ ] **Test offline behavior** - What happens with no internet?

### 7. Performance & Optimization
- [ ] **Test on low-end devices** - Android budget phones, older iPhones
- [ ] **Optimize image loading** - Add image caching/compression
- [ ] **Test with slow network** - 3G/4G speeds
- [ ] **Profile app performance** - Use React Native Profiler
- [ ] **Reduce bundle size** - Check for unused dependencies

### 8. UI/UX Polish
- [ ] **Test on different screen sizes** - iPhone SE to iPad, various Android
- [ ] **Test dark mode** - If supported, ensure it works
- [ ] **Add pull-to-refresh** - Where appropriate (wishlist, orders)
- [ ] **Test keyboard behavior** - Login forms, search
- [ ] **Add haptic feedback** - Button presses, actions

---

## 🟢 Nice to Have (Can Fix After Release)

### 9. Analytics & Monitoring
- [ ] **Set up Sentry** - Error tracking (already configured, verify it works)
- [ ] **Add analytics events** - Track user actions (purchases, views)
- [ ] **Set up crash reporting** - Monitor app crashes
- [ ] **Add performance monitoring** - Track API response times

### 10. Testing
- [ ] **Write unit tests** - Critical functions
- [ ] **Write integration tests** - API calls, auth flow
- [ ] **Manual testing checklist** - Test all major flows
- [ ] **Beta testing** - Get real users to test

### 11. Documentation
- [ ] **Update README** - Setup instructions
- [ ] **Document environment variables** - Required backend vars
- [ ] **Create deployment guide** - How to build and submit
- [ ] **Document API endpoints** - Backend API documentation

### 12. App Store Preparation
- [ ] **App Store screenshots** - All required sizes
- [ ] **App Store description** - Compelling copy
- [ ] **Privacy policy URL** - Required for App Store
- [ ] **Terms of service URL** - Required for App Store
- [ ] **App Store keywords** - SEO optimization
- [ ] **Support email** - For App Store listing

---

## 📱 Platform-Specific Requirements

### iOS
- [ ] **Test on iOS 15+** - Minimum supported version
- [ ] **Test on iPad** - If supporting tablets
- [ ] **App Store Connect setup** - Create app listing
- [ ] **TestFlight beta** - Internal testing
- [ ] **Privacy permissions** - Camera, photos (already in app.json ✅)

### Android
- [ ] **Test on Android 10+** - Minimum supported version
- [ ] **Google Play Console setup** - Create app listing
- [ ] **Internal testing track** - Alpha/beta testing
- [ ] **APK/AAB signing** - Production signing key
- [ ] **Permissions** - Camera, storage (already in app.json ✅)

---

## 🚀 Pre-Launch Checklist

### Final Testing
- [ ] **Smoke test all features** - Login, browse, cart, checkout, wishlist
- [ ] **Test on real devices** - Not just simulators
- [ ] **Test with real Shopify store** - Production store
- [ ] **Test with real payment methods** - Complete purchase
- [ ] **Test account creation** - New user signup
- [ ] **Test account sync** - Store login → app login

### Build & Deploy
- [ ] **Production build** - `eas build --platform ios --profile production`
- [ ] **Production build** - `eas build --platform android --profile production`
- [ ] **Test production builds** - Install and test
- [ ] **Submit to App Store** - iOS submission
- [ ] **Submit to Google Play** - Android submission

### Post-Launch
- [ ] **Monitor crash reports** - First 24 hours
- [ ] **Monitor user feedback** - App Store reviews
- [ ] **Monitor API usage** - Backend performance
- [ ] **Prepare hotfix** - If critical bugs found

---

## 🔧 Quick Fixes Needed

1. **Update EAS project ID**: 
   ```bash
   eas init
   # Then update eas.json with the project ID
   ```

2. **Update app version**:
   - Edit `app.json`: `"version": "1.0.1"` (or appropriate version)
   - iOS: `"buildNumber": "2"`
   - Android: `"versionCode": 2`

3. **Test checkout end-to-end**:
   - Add items to cart
   - Go through checkout
   - Complete purchase
   - Verify order appears in account

4. **Test loyalty points**:
   - Make a purchase
   - Verify points are awarded
   - Try to redeem points
   - Verify discount code is created

---

## 📝 Notes

- Most critical items are security and checkout testing
- App is functionally complete, needs polish and testing
- Consider a beta release first (TestFlight/Internal Testing)
- Monitor closely for first week after launch

---

**Last Updated**: Based on current codebase state
**Priority**: Focus on 🔴 Critical items first, then 🟡 Important items



