// app/license-privacy.tsx
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import Header from "./components/Header";
import { useTheme } from "./utils/ThemeContext";

const sections = [
  {
    icon: "shield-checkmark-outline" as const,
    iconLib: "ionicon",
    title: "Data Collection Policy",
    body: "Lumina does not collect or carry private user data beyond what is strictly needed to authenticate and personalise your learning experience. We do not sell, share, lease, or trade any personal data with third parties under any circumstances.",
  },
  {
    icon: "lock-closed-outline" as const,
    iconLib: "ionicon",
    title: "What We Store",
    body: "We store only your first name, surname, school ID (optional), a secure password hash (bcrypt), and your exam progress records. No sensitive personal information such as government ID, financial records, or location data is ever collected.",
  },
  {
    icon: "cloud-offline-outline" as const,
    iconLib: "ionicon",
    title: "Data Residency",
    body: "All data is stored on secure Google Firebase servers. Your data resides in Google's Cloud Firestore with strict access rules that prevent any unauthorised read or write access.",
  },
  {
    icon: "card-outline" as const,
    iconLib: "ionicon",
    title: "Payment Data",
    body: "Payment processing is handled exclusively by Monnify (a licensed Nigerian payment service provider). Lumina never stores card numbers, bank account details, or any raw payment credentials. Only your subscription status (PAID / UNPAID) is stored.",
  },
  {
    icon: "person-remove-outline" as const,
    iconLib: "ionicon",
    title: "Your Rights",
    body: "You may request deletion of your account and all associated data at any time by contacting Lumina support. Upon deletion, all records associated with your Student ID will be permanently erased from our servers within 30 days.",
  },
  {
    icon: "document-text-outline" as const,
    iconLib: "ionicon",
    title: "License",
    body: "The Lumina application, including all question databases, adaptive learning algorithms, and UI components, is proprietary software. Unauthorised reproduction, redistribution, or reverse engineering is strictly prohibited. For licensing inquiries please contact support.",
  },
];

export default function LicensePrivacyScreen() {
  const { theme } = useTheme();
  const router = useRouter();

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.background }]}>
      <Header title="Privacy & License" onBurgerPress={() => {}} showBack />
      <ScrollView contentContainerStyle={styles.content}>
        {/* Hero Banner */}
        <View
          style={[styles.heroBanner, { backgroundColor: theme.colors.primary }]}
        >
          <Ionicons name="shield-checkmark" size={40} color="#F59E0B" />
          <Text style={styles.heroTitle}>Your Privacy Matters</Text>
          <Text style={styles.heroSub}>
            Lumina is committed to absolute transparency about how your data is
            used.
          </Text>
        </View>

        {/* Key Promise */}
        <View
          style={[
            styles.promiseCard,
            { backgroundColor: "#FEF3C7", borderColor: "#F59E0B" },
          ]}
        >
          <Text style={[styles.promiseTitle, { color: "#92400E" }]}>
            🔒 Our Core Promise
          </Text>
          <Text style={[styles.promiseBody, { color: "#78350F" }]}>
            &quot;Lumina does not collect or carry private user data. Your
            information is yours — always.&quot;
          </Text>
        </View>

        {/* Sections */}
        {sections.map((section, i) => (
          <View
            key={i}
            style={[
              styles.sectionCard,
              {
                backgroundColor: theme.colors.card,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <View style={styles.sectionHeader}>
              <Ionicons
                name={section.icon}
                size={22}
                color={theme.colors.primary}
              />
              <Text
                style={[styles.sectionTitle, { color: theme.colors.primary }]}
              >
                {section.title}
              </Text>
            </View>
            <Text style={[styles.sectionBody, { color: theme.colors.text }]}>
              {section.body}
            </Text>
          </View>
        ))}

        {/* Footer */}
        <Text style={[styles.footer, { color: theme.colors.subtext }]}>
          Last updated: April 2026 · Lumina Learning Systems
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  heroBanner: {
    borderRadius: 18,
    padding: 28,
    alignItems: "center",
    marginBottom: 16,
    gap: 8,
  },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
  },
  heroSub: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 20,
  },
  promiseCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 18,
    marginBottom: 16,
  },
  promiseTitle: {
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 6,
  },
  promiseBody: {
    fontSize: 14,
    lineHeight: 22,
    fontStyle: "italic",
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  sectionBody: {
    fontSize: 14,
    lineHeight: 22,
  },
  footer: {
    textAlign: "center",
    fontSize: 12,
    marginTop: 16,
  },
});
