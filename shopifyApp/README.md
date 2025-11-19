# FaceShine Mobile App

A React Native mobile application for FaceShine e-commerce platform, built with Expo and integrated with Shopify.

## 🚀 Features

- **Product Browsing**: Browse products, categories, and collections
- **Shopping Cart**: Add items, manage cart, and checkout
- **Wishlist**: Save favorite products (guest and authenticated)
- **User Accounts**: Sign up, login, and manage profile
- **Orders**: View order history and details
- **Loyalty Program**: Earn and redeem points
- **Search**: Search products across the store
- **Guest Browsing**: Browse without signing in

## 📋 Prerequisites

- Node.js 18+ and npm/yarn
- Expo CLI (`npm install -g expo-cli`)
- EAS CLI (`npm install -g eas-cli`)
- Expo account (for building and publishing)

## 🛠️ Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Required variables:
- `EXPO_PUBLIC_API_URL`: Your backend API URL
- `EXPO_PUBLIC_SHOP_DOMAIN`: Your Shopify store domain
- `EXPO_PUBLIC_EXPO_PROJECT_ID`: Your Expo project ID (get from `eas init`)

### 3. Initialize EAS Project

```bash
eas init
```

This will create an EAS project and update `app.json` with your project ID.

### 4. Start Development Server

```bash
npm start
```

Or for specific platforms:
```bash
npm run ios      # iOS simulator
npm run android  # Android emulator
npm run web      # Web browser
```

## 🏗️ Building

### Development Build

```bash
eas build --profile development --platform ios
eas build --profile development --platform android
```

### Preview Build (Internal Testing)

```bash
eas build --profile preview --platform ios
eas build --profile preview --platform android
```

### Production Build

```bash
eas build --profile production --platform ios
eas build --profile production --platform android
```

## 📱 Publishing

### iOS (App Store)

1. Build production app: `eas build --profile production --platform ios`
2. Submit to App Store: `eas submit --platform ios`
3. Or manually upload via App Store Connect

### Android (Google Play)

1. Build production app: `eas build --profile production --platform android`
2. Submit to Google Play: `eas submit --platform android`
3. Or manually upload via Google Play Console

## 🧪 Testing

### Manual Testing Checklist

- [ ] Authentication (login, signup, logout)
- [ ] Product browsing and search
- [ ] Add to cart and checkout
- [ ] Wishlist (add, remove, sync)
- [ ] Orders (view, details)
- [ ] Loyalty program (balance, ledger, redemption)
- [ ] Guest browsing
- [ ] Error handling
- [ ] Network failures
- [ ] Offline mode

### Testing on Real Devices

1. Install Expo Go app on your device
2. Scan QR code from `npm start`
3. Or install development build: `eas build --profile development`

## 📁 Project Structure

```
shopifyApp/
├── app/                    # App screens (Expo Router)
│   ├── (tabs)/            # Tab navigation screens
│   ├── login.tsx          # Login screen
│   ├── signup.tsx         # Signup screen
│   └── ...
├── components/            # Reusable components
├── context/              # React Context providers
├── api/                  # API client functions
├── config/               # Configuration files
├── hooks/                # Custom React hooks
├── types/                # TypeScript types
├── utils/                # Utility functions
└── assets/               # Images, fonts, etc.
```

## 🔧 Configuration

### App Configuration

Edit `app.json` for:
- App name, version, bundle identifiers
- Icons and splash screens
- Permissions
- Deep linking

### Build Configuration

Edit `eas.json` for:
- Build profiles (development, preview, production)
- Resource classes
- Build types

## 🐛 Troubleshooting

### Common Issues

**Build fails:**
- Check environment variables are set
- Verify EAS project ID is correct
- Check bundle identifiers are unique

**API errors:**
- Verify `EXPO_PUBLIC_API_URL` is correct
- Check backend is running and accessible
- Verify CORS settings on backend

**App crashes:**
- Check Sentry for error reports
- Review error logs in development
- Test on different devices

## 📚 Documentation

- [Expo Documentation](https://docs.expo.dev/)
- [React Native Documentation](https://reactnative.dev/)
- [EAS Build Documentation](https://docs.expo.dev/build/introduction/)

## 🔐 Security

- All Shopify tokens are stored on backend
- API calls go through backend proxy
- Secure token storage using AsyncStorage
- Authentication required for sensitive operations

## 📝 License

ISC

## 👥 Support

For issues or questions, contact: support@faceshine.me



