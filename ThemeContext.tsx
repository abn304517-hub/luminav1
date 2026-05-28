// app/utils/ThemeContext.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useState } from "react";

export interface Theme {
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    primary: string;
    accent: string;
    text: string;
    subtext: string;
    border: string;
    card: string;
    highlight: string;
    error: string;
  };
}

const lightTheme: Theme = {
  isDark: false,
  colors: {
    background: "#F7F7F7",
    surface: "#FFFFFF",
    primary: "#1E3A8A",
    accent: "#1E3A8A",
    text: "#1A1A2E",
    subtext: "#6B7280",
    border: "#E5E7EB",
    card: "#FFFFFF",
    highlight: "#F59E0B",
    error: "#EF4444",
  },
};

const darkTheme: Theme = {
  isDark: true,
  colors: {
    background: "#0F172A",
    surface: "#1E293B",
    primary: "#3B82F6",
    accent: "#60A5FA",
    text: "#E2E8F0",
    subtext: "#94A3B8",
    border: "#334155",
    card: "#1E293B",
    highlight: "#F59E0B",
    error: "#F87171",
  },
};

interface ThemeContextValue {
  theme: Theme;
  toggleDark: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: lightTheme,
  toggleDark: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem("lumina_dark_mode").then((val) => {
      if (val === "true") setIsDark(true);
    });
  }, []);

  const toggleDark = () => {
    setIsDark((prev) => {
      const next = !prev;
      AsyncStorage.setItem("lumina_dark_mode", next.toString());
      return next;
    });
  };

  const theme = isDark ? darkTheme : lightTheme;

  return (
    <ThemeContext.Provider value={{ theme, toggleDark }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
