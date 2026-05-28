// jambTestResult.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

interface Attempt {
  questionId: number;
  subject: string;
  topic: string;
  subtopic: string;
  isCorrect: boolean;
  selectedAnswer: string;
  correctAnswer: string;
  explanation?: string;
  timeTaken: number;
  timestamp: string;
}

export default function JambTestResult() {
  const { studentId } = useLocalSearchParams<{ studentId: string }>();

  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [score, setScore] = useState(0);
  const [totalScore, setTotalScore] = useState(0);
  const [subjectStats, setSubjectStats] = useState<
    Record<string, { correct: number; total: number }>
  >({});
  const [topicStats, setTopicStats] = useState<
    Record<string, { correct: number; total: number }>
  >({});
  const [strongestTopic, setStrongestTopic] = useState<string | null>(null);
  const [weakestTopic, setWeakestTopic] = useState<string | null>(null);

  // 🔥 NEW STATES
  const [carelessErrors, setCarelessErrors] = useState<string[]>([]);
  const [conceptualErrors, setConceptualErrors] = useState<string[]>([]);
  const [recommendations, setRecommendations] = useState<string[]>([]);
  const [avgTime, setAvgTime] = useState(0);

  useEffect(() => {
    const loadResult = async () => {
      if (!studentId) return;

      const stored = await AsyncStorage.getItem(`lastExamAttempt_${studentId}`);
      if (!stored) return;

      const parsed = JSON.parse(stored);
      const savedAttempts: Attempt[] = parsed.attempts;

      if (!Array.isArray(savedAttempts) || savedAttempts.length === 0) return;

      setAttempts(savedAttempts);

      let correctCount = 0;
      let totalTime = 0;

      const subjects: Record<string, { correct: number; total: number }> = {};
      const topics: Record<string, { correct: number; total: number }> = {};

      const carelessSet = new Set<string>();
      const conceptualSet = new Set<string>();

      savedAttempts.forEach((attempt) => {
        if (attempt.isCorrect) correctCount++;

        totalTime += attempt.timeTaken;

        // Subject stats
        if (!subjects[attempt.subject])
          subjects[attempt.subject] = { correct: 0, total: 0 };
        subjects[attempt.subject].total++;
        if (attempt.isCorrect) subjects[attempt.subject].correct++;

        // Topic stats
        if (!topics[attempt.topic])
          topics[attempt.topic] = { correct: 0, total: 0 };
        topics[attempt.topic].total++;
        if (attempt.isCorrect) topics[attempt.topic].correct++;

        // 🔥 ERROR CLASSIFICATION
        if (!attempt.isCorrect) {
          if (attempt.timeTaken < 8) {
            carelessSet.add(attempt.topic);
          } else {
            conceptualSet.add(attempt.topic);
          }
        }
      });

      setSubjectStats(subjects);
      setTopicStats(topics);

      const totalQ = savedAttempts.length;
      const percent = Math.round((correctCount / totalQ) * 100);
      const totalPts = Math.round((correctCount / totalQ) * 400);

      setScore(percent);
      setTotalScore(totalPts);

      setAvgTime(Math.round(totalTime / totalQ));

      setCarelessErrors(Array.from(carelessSet));
      setConceptualErrors(Array.from(conceptualSet));

      // ----------------------------
      // Strongest & Weakest
      // ----------------------------
      let strongest = null;
      let weakest = null;
      let highest = -1;
      let lowest = 101;

      Object.keys(topics).forEach((topic) => {
        const acc = (topics[topic].correct / topics[topic].total) * 100;

        if (acc > highest) {
          highest = acc;
          strongest = topic;
        }
        if (acc < lowest) {
          lowest = acc;
          weakest = topic;
        }
      });

      setStrongestTopic(strongest);
      setWeakestTopic(weakest);

      // ----------------------------
      // 🔥 SMART RECOMMENDATIONS
      // ----------------------------
      const recs: string[] = [];

      if (avgTime < 10) {
        recs.push("You are rushing. Slow down and read questions carefully.");
      }

      if (carelessSet.size > 0) {
        recs.push(
          `You make careless mistakes in: ${Array.from(carelessSet).join(
            ", "
          )}. Focus on accuracy.`
        );
      }

      if (conceptualSet.size > 0) {
        recs.push(
          `You have weak understanding in: ${Array.from(conceptualSet).join(
            ", "
          )}. Study these topics deeply.`
        );
      }

      if (percent < 50) {
        recs.push("Your foundation is weak. Focus on basics before speed.");
      } else if (percent > 75) {
        recs.push("Good performance. Start practicing harder questions.");
      }

      setRecommendations(recs);

      // ----------------------------
      // 🔥 URGENCY MAP (FOR ADAPTIVE ENGINE)
      // ----------------------------
      const urgencyMap: Record<string, number> = {};

      Object.keys(topics).forEach((topic) => {
        const stat = topics[topic];
        const acc = stat.correct / stat.total;

        let urgency = 0;

        if (acc < 0.4) urgency += 0.9;
        else if (acc < 0.6) urgency += 0.7;
        else if (acc < 0.8) urgency += 0.4;
        else urgency += 0.1;

        if (carelessSet.has(topic)) urgency += 0.2;
        if (conceptualSet.has(topic)) urgency += 0.3;

        urgencyMap[topic] = Math.min(1, urgency);
      });

      // 🔥 SAVE URGENCY FOR NEXT EXAM
      await AsyncStorage.setItem(
        `urgencyMap_${studentId}`,
        JSON.stringify(urgencyMap)
      );

      // -----------------------------
      // SAVE TO pastResults (UNCHANGED)
      // -----------------------------
      const pastKey = `pastResults_${studentId}`;
      const existing = await AsyncStorage.getItem(pastKey);

      let pastResults = existing ? JSON.parse(existing) : [];

      const alreadySaved = pastResults.some(
        (e: any) => e.completedAt === parsed.completedAt
      );

      if (!alreadySaved) {
        pastResults.push({
          examId: parsed.examId || Date.now().toString(),
          type: "JAMB",
          date: parsed.completedAt,
          score: percent,
          questions: savedAttempts.map((a) => ({
            subject: a.subject,
            topic: a.topic,
            subtopic: a.subtopic,
            correctAnswer: a.correctAnswer,
          })),
          answers: savedAttempts.map((a) => a.selectedAnswer),
        });

        await AsyncStorage.setItem(pastKey, JSON.stringify(pastResults));
      }
    };

    loadResult();
  }, [studentId]);

  const renderColoredBar = (percent: number) => {
    let barColor = "#2A9D8F";
    if (percent < 60) barColor = "#E63946";
    else if (percent < 80) barColor = "#F4A261";

    return (
      <View style={styles.barContainer}>
        <View
          style={[
            styles.filledBar,
            { width: `${percent}%`, backgroundColor: barColor },
          ]}
        />
        <Text style={styles.barLabel}>{percent}%</Text>
      </View>
    );
  };

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>JAMB Exam Result</Text>

      <Text style={styles.totalScore}>🏆 Total Score: {totalScore} / 400</Text>
      <Text style={styles.scorePercent}>Percentage: {score}%</Text>
      {renderColoredBar(score)}

      {/* 🔥 NEW INSIGHT */}
      <Text style={{ marginTop: 10 }}>⏱ Avg Time per Question: {avgTime}s</Text>

      {strongestTopic && weakestTopic && (
        <Text style={styles.topicsSummary}>
          Strongest: {strongestTopic} ✅{"\n"}
          Weakest: {weakestTopic} ❌
        </Text>
      )}

      {/* 🔥 INTELLIGENCE FEEDBACK */}
      {recommendations.length > 0 && (
        <>
          <Text style={styles.section}>🧠 Insights:</Text>
          {recommendations.map((rec, i) => (
            <Text key={i} style={{ marginBottom: 4 }}>
              • {rec}
            </Text>
          ))}
        </>
      )}

      <Text style={styles.section}>📌 Topic Breakdown:</Text>
      {Object.keys(topicStats).map((topic) => {
        const stat = topicStats[topic];
        const acc = Math.round((stat.correct / stat.total) * 100);
        return (
          <View key={topic} style={styles.topicRow}>
            <Text style={styles.topicName}>
              {topic}: {stat.correct}/{stat.total}
            </Text>
            {renderColoredBar(acc)}
          </View>
        );
      })}

      <Text style={styles.section}>📝 Question Review:</Text>
      {attempts.map((attempt, index) => (
        <View key={index} style={styles.questionReview}>
          <Text>
            {index + 1}. {attempt.questionId}{" "}
            {attempt.isCorrect ? "✅" : "❌"}
          </Text>
          {!attempt.isCorrect && (
            <Text>Correct: {attempt.correctAnswer}</Text>
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: "#F7F6F2" },
  title: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#1E3A8A",
    marginBottom: 10,
  },
  totalScore: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#2A9D8F",
  },
  scorePercent: { fontSize: 18, marginBottom: 6 },
  topicsSummary: { fontSize: 16, marginVertical: 10 },
  section: {
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 15,
    color: "#1E3A8A",
  },
  topicRow: { marginBottom: 8 },
  topicName: { fontSize: 16 },
  barContainer: {
    height: 14,
    backgroundColor: "#ddd",
    borderRadius: 8,
    marginVertical: 4,
    overflow: "hidden",
  },
  filledBar: { height: "100%" },
  barLabel: {
    position: "absolute",
    right: 6,
    top: 0,
    fontSize: 10,
    color: "#fff",
  },
  questionReview: {
    backgroundColor: "#fff",
    padding: 8,
    borderRadius: 6,
    marginBottom: 6,
  },
});