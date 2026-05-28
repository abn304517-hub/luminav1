// app/payment.tsx
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { collection, getDocs, query, updateDoc, where } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import Header from "./components/Header";
import { useTheme } from "./utils/ThemeContext";
import { firestore } from "./utils/firebase";

// ─── Monnify Sandbox Config (replace with live keys when ready) ──────────────
const MONNIFY_API_KEY = "MK_TEST_PLACEHOLDER_YOUR_API_KEY";
const MONNIFY_CONTRACT_CODE = "PLACEHOLDER_CONTRACT_CODE";
const MONNIFY_BASE_URL = "https://sandbox.monnify.com";
const AMOUNT = 1500;
const CURRENCY = "NGN";
const PLAN_LABEL = "3-Month Lumina Subscription";
// ─────────────────────────────────────────────────────────────────────────────

type Tab = "bank" | "card";

interface MonnifyTransaction {
  transactionReference: string;
  checkoutUrl: string;
  paymentReference: string;
  accountNumber?: string;
  bankName?: string;
}

export default function PaymentScreen() {
  const { theme } = useTheme();
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<Tab>("bank");
  const [studentId, setStudentId] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("Student");
  const [studentEmail, setStudentEmail] = useState("student@lumina.app");
  const [loading, setLoading] = useState(false);
  const [transaction, setTransaction] = useState<MonnifyTransaction | null>(null);
  const [showWebView, setShowWebView] = useState(false);
  const [webviewUrl, setWebviewUrl] = useState("");

  useEffect(() => {
    (async () => {
      const sid = await AsyncStorage.getItem("studentId");
      setStudentId(sid);
      if (sid) {
        const q = query(collection(firestore, "students"), where("studentId", "==", sid));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const data = snap.docs[0].data();
          setStudentName(`${data.firstName} ${data.surname}`);
          setStudentEmail(`${data.studentId}@lumina.noreply`);
        }
      }
    })();
  }, []);

  // Mark student as PAID in Firestore
  const markAsPaid = async () => {
    if (!studentId) return;
    try {
      const q = query(collection(firestore, "students"), where("studentId", "==", studentId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        await updateDoc(snap.docs[0].ref, { paymentStatus: "PAID" });
      }
      Alert.alert(
        "Payment Successful! 🎉",
        "Your Lumina subscription is now active. Enjoy 3 months of full access!",
        [{ text: "Continue", onPress: () => router.replace(`/dashboard?studentId=${studentId}`) }]
      );
    } catch (e) {
      Alert.alert("Error", "Payment recorded but failed to update status. Contact support.");
    }
  };

  // Initialize Monnify transaction
  const initializeTransaction = async () => {
    if (!studentId) {
      Alert.alert("Error", "No student session found. Please log in again.");
      return;
    }
    setLoading(true);
    try {
      // Encode credentials (Base64)
      const credentials = btoa(`${MONNIFY_API_KEY}:${MONNIFY_CONTRACT_CODE}`);

      // Step 1: Authenticate
      const authRes = await fetch(`${MONNIFY_BASE_URL}/api/v1/auth/login`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/json",
        },
      });
      const authData = await authRes.json();
      const accessToken = authData?.responseBody?.accessToken;

      if (!accessToken) {
        throw new Error("Authentication failed. Check Monnify credentials.");
      }

      // Step 2: Initialize Transaction
      const txRes = await fetch(`${MONNIFY_BASE_URL}/api/v1/merchant/transactions/init-transaction`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: AMOUNT,
          customerName: studentName,
          customerEmail: studentEmail,
          paymentReference: `LUMINA-${studentId}-${Date.now()}`,
          paymentDescription: PLAN_LABEL,
          currencyCode: CURRENCY,
          contractCode: MONNIFY_CONTRACT_CODE,
          redirectUrl: "https://lumina.app/payment-callback",
          paymentMethods: activeTab === "card" ? ["CARD"] : ["ACCOUNT_TRANSFER"],
        }),
      });
      const txData = await txRes.json();

      if (txData.requestSuccessful) {
        const body = txData.responseBody;
        setTransaction({
          transactionReference: body.transactionReference,
          checkoutUrl: body.checkoutUrl,
          paymentReference: body.paymentReference,
          accountNumber: body.bankTransferDetails?.accountNumber,
          bankName: body.bankTransferDetails?.bankName,
        });

        if (activeTab === "card") {
          // Open checkout in WebView
          setWebviewUrl(body.checkoutUrl);
          setShowWebView(true);
        }
      } else {
        throw new Error(txData.responseMessage || "Transaction init failed");
      }
    } catch (e: any) {
      Alert.alert(
        "⚠️ Payment Gateway Unavailable",
        e.message || "Monnify keys are not configured yet. The payment flow is ready — add your API keys to activate.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Handle WebView navigation for callback
  const handleWebViewNav = (navState: any) => {
    const url: string = navState.url || "";
    if (url.includes("payment-callback") && url.includes("paymentStatus=PAID")) {
      setShowWebView(false);
      markAsPaid();
    } else if (url.includes("paymentStatus=FAILED") || url.includes("paymentStatus=CANCELLED")) {
      setShowWebView(false);
      Alert.alert("Payment Failed", "Your payment was not completed. Please try again.");
    }
  };

  const c = theme.colors;

  // ─── WebView Mode ─────────────────────────────────────────────────────────
  if (showWebView) {
    return (
      <View style={{ flex: 1 }}>
        <Header title="Monnify Checkout" onBurgerPress={() => {}} showBack />
        <WebView
          source={{ uri: webviewUrl }}
          onNavigationStateChange={handleWebViewNav}
          startInLoadingState
          renderLoading={() => (
            <View style={styles.webviewLoading}>
              <ActivityIndicator size="large" color={c.primary} />
              <Text style={{ color: c.text, marginTop: 12 }}>Loading payment gateway...</Text>
            </View>
          )}
        />
        <TouchableOpacity
          style={[styles.cancelWebviewBtn, { backgroundColor: c.surface }]}
          onPress={() => setShowWebView(false)}
        >
          <Text style={{ color: "#EF4444", fontWeight: "700" }}>✕ Cancel Payment</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ─── Normal Screen ────────────────────────────────────────────────────────
  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <Header title="Subscribe" onBurgerPress={() => {}} showBack />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Hero */}
        <View style={[styles.hero, { backgroundColor: c.primary }]}>
          <MaterialIcons name="star" size={38} color="#F59E0B" />
          <Text style={styles.heroTitle}>Lumina Premium</Text>
          <View style={styles.priceRow}>
            <Text style={styles.priceCurrency}>₦</Text>
            <Text style={styles.priceAmount}>1,500</Text>
          </View>
          <Text style={styles.pricePlan}>3-Month Subscription</Text>
          <View style={styles.featurePills}>
            {["WAEC Module", "JAMB Module", "ALM Engine", "Progress Tracking"].map((f) => (
              <View key={f} style={styles.pill}>
                <Text style={styles.pillText}>✓ {f}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Tabs */}
        <View style={[styles.tabs, { backgroundColor: c.surface, borderColor: c.border }]}>
          {([
            { key: "bank", label: "Bank Transfer", icon: "business-outline" },
            { key: "card", label: "Card Payment", icon: "card-outline" },
          ] as { key: Tab; label: string; icon: any }[]).map((tab) => (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tab,
                activeTab === tab.key && [styles.activeTab, { backgroundColor: c.primary }],
              ]}
              onPress={() => { setActiveTab(tab.key); setTransaction(null); }}
            >
              <Ionicons
                name={tab.icon}
                size={18}
                color={activeTab === tab.key ? "#fff" : c.subtext}
              />
              <Text style={[
                styles.tabText,
                { color: activeTab === tab.key ? "#fff" : c.subtext },
              ]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Bank Transfer Details */}
        {activeTab === "bank" && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.cardTitle, { color: c.primary }]}>
              Bank Transfer Instructions
            </Text>

            {transaction?.accountNumber ? (
              <>
                <View style={[styles.accountBox, { backgroundColor: c.primary + "12", borderColor: c.primary }]}>
                  <Text style={[styles.bankName, { color: c.subtext }]}>{transaction.bankName}</Text>
                  <Text style={[styles.accountNumber, { color: c.text }]}>{transaction.accountNumber}</Text>
                  <Text style={[styles.accountNote, { color: c.subtext }]}>
                    Transfer exactly ₦1,500. Account expires in 30 minutes.
                  </Text>
                </View>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: "#059669" }]}
                  onPress={markAsPaid}
                >
                  <Text style={styles.btnText}>I've Made the Transfer ✓</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={[styles.infoText, { color: c.subtext }]}>
                  Click below to generate a dedicated virtual account for your transfer.
                  The account is valid for 30 minutes.
                </Text>
                <TouchableOpacity
                  style={[styles.btn, { backgroundColor: c.primary, opacity: loading ? 0.7 : 1 }]}
                  onPress={initializeTransaction}
                  disabled={loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.btnText}>Generate Payment Account</Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>
        )}

        {/* Card Payment */}
        {activeTab === "card" && (
          <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={[styles.cardTitle, { color: c.primary }]}>Card Payment</Text>
            <Text style={[styles.infoText, { color: c.subtext }]}>
              You'll be redirected to the secure Monnify checkout to complete payment with your
              debit or credit card. We support all major Nigerian banks.
            </Text>
            <View style={styles.cardLogos}>
              {["Visa", "MasterCard", "Verve"].map((brand) => (
                <View key={brand} style={[styles.brandBadge, { borderColor: c.border }]}>
                  <Text style={[styles.brandText, { color: c.text }]}>{brand}</Text>
                </View>
              ))}
            </View>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: c.primary, opacity: loading ? 0.7 : 1 }]}
              onPress={initializeTransaction}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnText}>Pay ₦1,500 Securely →</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Security note */}
        <View style={styles.securityNote}>
          <Ionicons name="shield-checkmark-outline" size={16} color={c.subtext} />
          <Text style={[styles.securityText, { color: c.subtext }]}>
            Payments secured by Monnify · PCI DSS Compliant · 256-bit SSL
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 16, paddingBottom: 50 },
  hero: {
    borderRadius: 22,
    padding: 28,
    alignItems: "center",
    gap: 6,
    marginBottom: 18,
    elevation: 5,
  },
  heroTitle: { color: "#fff", fontSize: 24, fontWeight: "800" },
  priceRow: { flexDirection: "row", alignItems: "flex-start", marginTop: 4 },
  priceCurrency: { color: "rgba(255,255,255,0.8)", fontSize: 20, fontWeight: "700", marginTop: 6 },
  priceAmount: { color: "#fff", fontSize: 48, fontWeight: "900", lineHeight: 52 },
  pricePlan: { color: "rgba(255,255,255,0.75)", fontSize: 14, marginTop: -4 },
  featurePills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
    marginTop: 14,
  },
  pill: {
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  pillText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  tabs: {
    flexDirection: "row",
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    marginBottom: 16,
    gap: 4,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  activeTab: {},
  tabText: { fontSize: 13, fontWeight: "700" },
  card: {
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 14,
  },
  accountBox: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 20,
    alignItems: "center",
    marginBottom: 14,
    gap: 6,
  },
  bankName: { fontSize: 13, fontWeight: "600" },
  accountNumber: { fontSize: 28, fontWeight: "900", letterSpacing: 2 },
  accountNote: { fontSize: 12, textAlign: "center", marginTop: 4 },
  infoText: { fontSize: 14, lineHeight: 22, marginBottom: 16 },
  btn: {
    padding: 16,
    borderRadius: 14,
    alignItems: "center",
    elevation: 2,
  },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  cardLogos: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  brandBadge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  brandText: { fontSize: 12, fontWeight: "700" },
  securityNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 8,
  },
  securityText: { fontSize: 11, textAlign: "center" },
  webviewLoading: {
    position: "absolute",
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelWebviewBtn: {
    padding: 16,
    alignItems: "center",
    elevation: 4,
  },
});
