// app/intervention.tsx

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

// Engines
import { Question } from "../app/engine/adaptiveEngine";
import {
  Intervention,
  trackTopicStruggle,
} from "../app/engine/interventionEngine";
import {
  SessionState,
  loadSession,
  initializeSession,
} from "../app/engine/sessionEngine";

export default function InterventionScreen() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();
  const router = useRouter();

  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [session, setSession] = useState<SessionState | null>(null);

  // ----------------------------
  // LOAD SESSION + INTERVENTIONS
  // ----------------------------
  useEffect(() => {
    const init = async () => {
      if (!studentId) return;

      let loadedSession = await loadSession(studentId);
      if (!loadedSession) {
        loadedSession = initializeSession(studentId, "General");
      }
      setSession(loadedSession);

      const stored = await AsyncStorage.getItem(`interventions_${studentId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setInterventions(parsed);
      }
    };
    init();
  }, [studentId]);

  // ----------------------------
  // ADD INTERVENTION (REAL LOGIC)
  // ----------------------------
  const addIntervention = async (question: Question, isCorrect: boolean) => {
    if (!session || !studentId) return;

    const newIntervention = trackTopicStruggle(session, question, isCorrect);

    if (newIntervention) {
      const updated = [...interventions, newIntervention];
      setInterventions(updated);

      await AsyncStorage.setItem(
        `interventions_${studentId}`,
        JSON.stringify(updated)
      );
    }
  };

  // ----------------------------
  // SIMULATION (REALISTIC)
  // ----------------------------
  const simulateWrongAnswer = async () => {
    if (!session) return;

    const topic =
      Object.keys(session.model.topicStats || {})[0] || "Algebra";

    const dummyQuestion: Question = {
      id: Date.now(),
      subject: "Mathematics",
      topic,
      subtopic: "General",
      difficulty: "medium",
      question: "Dummy Question",
      options: { A: "1", B: "2", C: "3", D: "4" },
      correctAnswer: "A",
    };

    await addIntervention(dummyQuestion, false);
  };

  // ----------------------------
  // RENDER INTERVENTION ITEM
  // ----------------------------
  const renderIntervention = (item: Intervention, index: number) => {
    const severityColor =
      item.severity && item.severity >= 4
        ? "#F87171" // red = critical
        : item.severity && item.severity >= 2
        ? "#FBBF24" // yellow = warning
        : "#34D399"; // green = low

    return (
      <View
        key={index}
        style={[styles.interventionBox, { borderLeftColor: severityColor }]}
      >
        <Text style={styles.interventionTopic}>• {item.topic}</Text>
        <Text style={styles.interventionMessage}>{item.message}</Text>
      </View>
    );
  };

  // ----------------------------
  // SORTED INTERVENTIONS (CRITICAL FIRST)
  // ----------------------------
  const sortedInterventions = [...interventions]
    .sort((a, b) => (b.severity ?? 0) - (a.severity ?? 0))
    .slice(-5)
    .reverse(); // keep latest 5, show highest severity at top

  // ----------------------------
  // UI
  // ----------------------------
  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Intervention Session</Text>
      <Text style={styles.subtitle}>Student ID: {studentId}</Text>

      <Text style={styles.text}>
        Real-time learning interventions based on student behavior, confidence, and performance.
      </Text>

      {/* Latest interventions */}
      {sortedInterventions.length > 0 && (
        <>
          <Text style={styles.section}>Latest Interventions</Text>
          {sortedInterventions.map(renderIntervention)}
        </>
      )}

      {/* Simulate */}
      <TouchableOpacity style={styles.button} onPress={simulateWrongAnswer}>
        <Text style={styles.buttonText}>Simulate Wrong Answer (Trigger AI)</Text>
      </TouchableOpacity>

      {/* Navigation */}
      <TouchableOpacity
        style={[styles.button, { backgroundColor: "#1E3A8A" }]}
        onPress={() =>
          router.push({ pathname: "./progress", params: { studentId } })
        }
      >
        <Text style={styles.buttonText}>Go Back to Progress</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ----------------------------
// STYLES (THEME + SEVERITY + READABILITY)
// ----------------------------
const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: "#F7F6F2" },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#1E3A8A",
    marginBottom: 12,
  },
  subtitle: { fontSize: 18, marginBottom: 10, color: "#334155" },
  text: { fontSize: 16, marginBottom: 12, color: "#475569" },
  section: {
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 20,
    marginBottom: 6,
    color: "#1E3A8A",
  },
  interventionBox: {
    backgroundColor: "#FFF3CD",
    padding: 12,
    borderRadius: 10,
    marginBottom: 8,
    borderLeftWidth: 6,
    borderLeftColor: "#34D399", // default low severity
  },
  interventionTopic: { fontWeight: "bold", fontSize: 16, color: "#1E293B" },
  interventionMessage: { fontSize: 14, color: "#1E293B", marginTop: 2 },
  button: {
    backgroundColor: "#2A9D8F",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginTop: 12,
    alignItems: "center",
  },
  buttonText: { color: "#FFF", fontWeight: "bold", fontSize: 16 },
});