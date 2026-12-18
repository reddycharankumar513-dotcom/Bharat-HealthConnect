import React from 'react';
import { Redirect } from 'expo-router';

export default function DoctorProfileAlias() {
  return <Redirect href="/(patient)/profile" />;
}
