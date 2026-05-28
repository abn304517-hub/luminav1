// app/_layout.tsx
import { Stack } from "expo-router";
import { ThemeProvider } from "./utils/ThemeContext";
import { useEffect } from "react";
import { initDatabase } from "../utils/database";
import bcrypt from "react-native-bcrypt";

// Fix: react-native-bcrypt needs a PRNG fallback on mobile (no Node crypto)
bcrypt.setRandomFallback((len: number) => {
  const buf: number[] = [];
  for (let i = 0; i < len; i++) {
    buf.push(Math.floor(Math.random() * 256));
  }
  return buf;
});

export default function RootLayout() {
  useEffect(() => {
    // Initialise SQLite once at app boot — seeds questions on first launch
    initDatabase().catch((err) =>
      console.error("[DB] Failed to initialise database:", err)
    );
  }, []);
  return (
    <ThemeProvider>
      <Stack>
        {/* Auth screens */}
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: "modal" }} />
        {/* Tabs dashboard */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* Main app screens */}
        <Stack.Screen name="dashboard" options={{ headerShown: false }} />
        <Stack.Screen name="account-settings" options={{ headerShown: false }} />
        <Stack.Screen name="license-privacy" options={{ headerShown: false }} />
        <Stack.Screen name="study-plan" options={{ headerShown: false }} />
        <Stack.Screen name="payment" options={{ headerShown: false }} />
        {/* WAEC screens */}
        <Stack.Screen name="tests/waec" options={{ headerShown: false }} />
        <Stack.Screen name="tests/waecSetup" options={{ headerShown: false }} />
        <Stack.Screen name="tests/waecExam" options={{ headerShown: false }} />
        {/* JAMB screens */}
        <Stack.Screen name="tests/jamb" options={{ headerShown: false }} />
        <Stack.Screen name="tests/jambSetup" options={{ headerShown: false }} />
        <Stack.Screen name="tests/jambExam" options={{ headerShown: false }} />
        <Stack.Screen name="tests/jambTestResult" options={{ headerShown: false }} />
        <Stack.Screen name="tests/progress" options={{ headerShown: false }} />
        <Stack.Screen name="tests/past" options={{ headerShown: false }} />
        {/* Teacher */}
        <Stack.Screen name="teacherDashboard" options={{ headerShown: false }} />
        <Stack.Screen name="teacher-register" options={{ headerShown: false }} />
      </Stack>
    </ThemeProvider>
  );
}
