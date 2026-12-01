module.exports = ({ config }) => {
  const merchantIdentifier = process.env.EXPO_PUBLIC_APPLE_MERCHANT_ID;
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  return {
    ...config,
    ...(process.env.EXPO_BASE_URL ? { experiments: { ...config.experiments, baseUrl: process.env.EXPO_BASE_URL } } : {}),
    plugins: [
      ['@stripe/stripe-react-native', {
        enableGooglePay: true,
        ...(merchantIdentifier ? { merchantIdentifier } : {}),
      }],
      'expo-secure-store',
      ['expo-notifications', { defaultChannel: 'orders' }],
    ],
    extra: { ...config.extra, ...(projectId ? { eas: { projectId } } : {}) },
  };
};
