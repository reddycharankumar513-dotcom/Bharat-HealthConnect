import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import LoginScreen from '@/app/(auth)/login';
import OnboardingScreen from '@/app/onboarding';
import EmergencySosScreen from '@/app/(emergency)/sos';

const wrap = (ui: React.ReactElement) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};

describe('Core Mobile Screens Rendering & Accessibility Interactions', () => {
  test('LoginScreen renders Emergency SOS access without login & Sandbox Quick-Fill disclosure', () => {
    const { getByText } = wrap(<LoginScreen />);
    expect(getByText(/EMERGENCY SOS/i)).toBeTruthy();
    expect(getByText(/Sandbox Role Quick-Fill/i)).toBeTruthy();
    expect(getByText(/zero real PHI/i)).toBeTruthy();
  });

  test('OnboardingScreen supports 5-step flow starting from 6-language selection', () => {
    const { getByText } = wrap(<OnboardingScreen />);
    expect(getByText(/Step 1 of 5/i)).toBeTruthy();
    expect(getByText(/తెలుగు/)).toBeTruthy();
    expect(getByText(/हिन्दी/)).toBeTruthy();
    fireEvent.press(getByText('Continue'));
    expect(getByText(/Step 2 of 5/i)).toBeTruthy();
  });

  test('EmergencySosScreen renders 112/108 dialers & offline first-aid without login', async () => {
    const { getByText } = wrap(<EmergencySosScreen />);
    await waitFor(() => expect(getByText(/GPS Locked/i)).toBeTruthy());
    expect(getByText(/Call 112/i)).toBeTruthy();
    expect(getByText(/Call 108/i)).toBeTruthy();
    expect(getByText(/Offline First-Aid Instructions/i)).toBeTruthy();
  });
});
