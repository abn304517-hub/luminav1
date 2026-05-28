// app/teacherDashboard.tsx — Full Teacher Dashboard (6 tabs)
import { FontAwesome5, Ionicons, MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  addDoc, collection, getDocs, orderBy,
  query, serverTimestamp, where, writeBatch, doc,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Switch,
} from "react-native";
import { firestore } from "./utils/firebase";
import { analyzePerformance } from "./engine/analyticsEngine";
import { useTheme } from "./utils/ThemeContext";

// ─── Types ────────────────────────────────────────────────────────────────────
interface Student {
  studentId: string;
  firstName: string;
  surname: string;
  schoolId?: string;
  paymentStatus: string;
  createdAt?: any;
}

interface StudentAnalysis {
  student: Student;
  avgScore: number;
  totalExams: number;
  trapsTriggered: number;
  avgTimePerQ: number;
  weakTopics: string[];
  trend: string;
  atRisk: boolean;
}

// ─── Analytics Algorithms ─────────────────────────────────────────────────────
function computeStudentAnalysis(results: any[], student: Student): StudentAnalysis {
  const analysis = analyzePerformance(results);
  const totalTraps = results.reduce((a: number, r: any) => a + (r.trapsCount || r.trapsTriggered || 0), 0);
  const totalTime = results.reduce((a: number, r: any) => a + (r.timeTaken || 120), 0);
  const totalQs = results.length > 0 ? Math.max(
    results.reduce((a: number, r: any) => a + (r.total || 1), 0), 1
  ) : 1;

  return {
    student,
    avgScore: analysis.averageScore,
    totalExams: results.length,
    trapsTriggered: totalTraps,
    avgTimePerQ: totalQs > 0 ? Math.round(totalTime / totalQs) : 0,
    weakTopics: analysis.weakTopics,
    trend: analysis.trend,
    atRisk: analysis.averageScore < 40,
  };
}

function computeClassStats(allAnalyses: StudentAnalysis[]) {
  if (allAnalyses.length === 0) return { classAvg: 0, atRiskCount: 0, completionRate: 0, totalExams: 0 };
  const classAvg = Math.round(allAnalyses.reduce((a, s) => a + s.avgScore, 0) / allAnalyses.length);
  const atRiskCount = allAnalyses.filter((s) => s.atRisk).length;
  const completionRate = Math.round((allAnalyses.filter((s) => s.totalExams > 0).length / allAnalyses.length) * 100);
  const totalExams = allAnalyses.reduce((a, s) => a + s.totalExams, 0);
  return { classAvg, atRiskCount, completionRate, totalExams };
}

function computeTopicHeatmap(allAnalyses: StudentAnalysis[]): Record<string, number> {
  const topicFreq: Record<string, number> = {};
  allAnalyses.forEach((a) => {
    a.weakTopics.forEach((t) => {
      topicFreq[t] = (topicFreq[t] || 0) + 1;
    });
  });
  return topicFreq;
}

// ─────────────────────────────────────────────────────────────────────────────
export default function TeacherDashboard() {
  const { teacherId } = useLocalSearchParams<{ teacherId: string }>();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const [activeTab, setActiveTab] = useState(0);
  const [students, setStudents] = useState<Student[]>([]);
  const [analyses, setAnalyses] = useState<StudentAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<StudentAnalysis | null>(null);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [showInterventionModal, setShowInterventionModal] = useState(false);
  const [interventionTarget, setInterventionTarget] = useState<StudentAnalysis | null>(null);
  const [interventionMsg, setInterventionMsg] = useState("");
  const [teacherName, setTeacherName] = useState("Teacher");
  const [teacherSchoolId, setTeacherSchoolId] = useState<string | null>(null);
  const [teacherSchoolName, setTeacherSchoolName] = useState<string>("");

  const TABS = ["Overview", "Students", "Topics", "Exams", "Analytics", "Interventions"];
  const ICONS = ["home", "people", "bar-chart", "document-text", "analytics", "megaphone"];

  // ─── Load all data ────────────────────────────────────────────────────────
  useEffect(() => {
    const loadData = async () => {
      try {
        // ── 1. Fetch teacher + their schoolId ──────────────────────────────────
        let schoolId: string | null = null;
        if (teacherId) {
          const tSnap = await getDocs(
            query(collection(firestore, "teachers"), where("teacherId", "==", teacherId))
          );
          if (!tSnap.empty) {
            const tData = tSnap.docs[0].data();
            setTeacherName(tData.name || "Teacher");
            schoolId = tData.schoolId || null;
            setTeacherSchoolId(schoolId);
            setTeacherSchoolName(tData.schoolName || schoolId || "Your School");
          }
        }

        // ── 2. Load students scoped to this school ────────────────────────────
        let sSnap;
        if (schoolId) {
          sSnap = await getDocs(
            query(collection(firestore, "students"), where("schoolId", "==", schoolId))
          );
        } else {
          // fallback: load all (for unscoped teachers)
          sSnap = await getDocs(collection(firestore, "students"));
        }
        const studentList: Student[] = sSnap.docs.map((d) => d.data() as Student);
        setStudents(studentList);

        // Get results per student
        const allAnalysesArr: StudentAnalysis[] = [];
        for (const student of studentList) {
          const rSnap = await getDocs(
            query(collection(firestore, "results"), where("studentId", "==", student.studentId))
          );
          const results = rSnap.docs.map((d) => ({
            ...d.data(),
            score: d.data().score || 0,
            date: d.data().timestamp?.toDate?.()?.toISOString() || new Date().toISOString(),
            questions: d.data().questions || [],
            answers: d.data().answers || {},
          }));
          allAnalysesArr.push(computeStudentAnalysis(results, student));
        }
        setAnalyses(allAnalysesArr);
      } catch (e) {
        console.error("Teacher dashboard load error:", e);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [teacherId]);

  const classStats = computeClassStats(analyses);
  const topicHeatmap = computeTopicHeatmap(analyses);
  const worstTopics = Object.entries(topicHeatmap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const atRiskStudents = analyses.filter((a) => a.atRisk);

  const filteredStudents = analyses.filter(
    (a) =>
      a.student.firstName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.student.surname.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.student.studentId.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // ─── Send Intervention ───────────────────────────────────────────────────
  const sendIntervention = async () => {
    if (!interventionTarget || !interventionMsg.trim()) return;
    try {
      await addDoc(collection(firestore, "interventions"), {
        teacherId,
        studentId: interventionTarget.student.studentId,
        message: interventionMsg,
        createdAt: serverTimestamp(),
      });
      // Also update student's local storage (for when they next check progress)
      const key = `interventions_${interventionTarget.student.studentId}`;
      const stored = await AsyncStorage.getItem(key) || "[]";
      const arr = JSON.parse(stored);
      arr.push({ message: interventionMsg, topic: interventionTarget.weakTopics[0] || "", timestamp: new Date().toISOString() });
      await AsyncStorage.setItem(key, JSON.stringify(arr));
      Alert.alert("✓ Sent", `Intervention sent to ${interventionTarget.student.firstName}.`);
      setInterventionMsg("");
      setShowInterventionModal(false);
    } catch (e) {
      Alert.alert("Error", "Failed to send intervention.");
    }
  };

  // ─── Logout ───────────────────────────────────────────────────────────────
  const handleLogout = async () => {
    await AsyncStorage.removeItem("teacherId");
    router.replace("/login");
  };

  if (loading) {
    return (
      <View style={[S.root, { backgroundColor: c.background }]}>
        <View style={[S.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
          <Text style={[S.taskTitle, { color: c.text }]}>Teacher Dashboard</Text>
        </View>
        <View style={S.center}>
          <MaterialIcons name="school" size={40} color={c.primary} />
          <Text style={[S.emptyText, { color: c.subtext }]}>Loading student data...</Text>
        </View>
      </View>
    );
  }

  // ─── Tab Renderer ─────────────────────────────────────────────────────────
  const renderTab = () => {
    switch (activeTab) {

      // ── 1. Overview ──────────────────────────────────────────────────────────
      case 0:
        return (
          <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>
            {/* Welcome */}
            <View style={[S.welcomeCard, { backgroundColor: c.primary }]}>
              <View>
                <Text style={S.welcomeGreeting}>Welcome back 👋</Text>
                <Text style={S.welcomeName}>{teacherName}</Text>
              </View>
              <TouchableOpacity onPress={handleLogout} style={S.logoutBtn}>
                <Ionicons name="log-out-outline" size={18} color="rgba(255,255,255,0.8)" />
              </TouchableOpacity>
            </View>

            {/* Quick Stats */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
              {[
                { label: "Total Students", value: students.length, icon: "people", color: "#1E3A8A" },
                { label: "Class Avg", value: `${classStats.classAvg}%`, icon: "bar-chart", color: "#059669" },
                { label: "Total Exams", value: classStats.totalExams, icon: "document-text", color: "#7C3AED" },
                { label: "Completion", value: `${classStats.completionRate}%`, icon: "checkmark-circle", color: "#F59E0B" },
              ].map((s) => (
                <View key={s.label} style={[S.statCard, { backgroundColor: c.card, borderColor: c.border }]}>
                  <Ionicons name={s.icon as any} size={22} color={s.color} />
                  <Text style={[S.statVal, { color: s.color }]}>{s.value}</Text>
                  <Text style={[S.statLabel, { color: c.subtext }]}>{s.label}</Text>
                </View>
              ))}
            </View>

            {/* At-Risk Alert */}
            {atRiskStudents.length > 0 && (
              <View style={[S.alertCard, { borderColor: "#FCA5A5", backgroundColor: "#FFF5F5" }]}>
                <View style={S.alertHeader}>
                  <Ionicons name="warning" size={18} color="#EF4444" />
                  <Text style={S.alertTitle}>⚠️ {atRiskStudents.length} Student{atRiskStudents.length !== 1 ? "s" : ""} At Risk</Text>
                </View>
                {atRiskStudents.slice(0, 3).map((a) => (
                  <TouchableOpacity
                    key={a.student.studentId}
                    style={S.alertRow}
                    onPress={() => { setSelectedStudent(a); setShowStudentModal(true); }}
                  >
                    <Text style={S.alertStudentName}>
                      {a.student.firstName} {a.student.surname}
                    </Text>
                    <Text style={[S.alertScore, { color: "#EF4444" }]}>{a.avgScore}% avg</Text>
                  </TouchableOpacity>
                ))}
                {atRiskStudents.length > 3 && (
                  <Text style={{ fontSize: 12, color: "#64748B", marginTop: 6 }}>
                    +{atRiskStudents.length - 3} more — go to Students tab
                  </Text>
                )}
              </View>
            )}

            {/* Worst Topics Alert */}
            {worstTopics.length > 0 && (
              <View style={[S.card, { backgroundColor: "#FEF3C7", borderColor: "#F59E0B" }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
                  <FontAwesome5 name="exclamation-triangle" size={14} color="#D97706" />
                  <Text style={{ fontSize: 14, fontWeight: "700", color: "#92400E" }}>
                    Most Problematic Topics
                  </Text>
                </View>
                {worstTopics.slice(0, 5).map(([topic, count], i) => (
                  <View key={topic} style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                    <Text style={{ fontSize: 12, color: "#78350F" }}>#{i + 1} {topic}</Text>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#D97706" }}>
                      {count} student{count !== 1 ? "s" : ""} struggling
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Activity Feed */}
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[S.panelTitle, { color: c.text }]}>Recent Activity</Text>
              {analyses.filter((a) => a.totalExams > 0).slice(0, 6).map((a) => (
                <View key={a.student.studentId} style={S.activityRow}>
                  <View style={[S.activityAvatar, { backgroundColor: c.primary + "20" }]}>
                    <Text style={[S.activityAvatarText, { color: c.primary }]}>
                      {a.student.firstName[0]}{a.student.surname[0]}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[S.activityName, { color: c.text }]}>
                      {a.student.firstName} {a.student.surname}
                    </Text>
                    <Text style={[S.activityDetail, { color: c.subtext }]}>
                      {a.totalExams} exam{a.totalExams !== 1 ? "s" : ""} · avg {a.avgScore}%
                    </Text>
                  </View>
                  <View style={[S.trendPill, {
                    backgroundColor: a.trend === "Improving" ? "#D1FAE5" : a.trend === "Declining" ? "#FEE2E2" : "#F1F5F9"
                  }]}>
                    <Ionicons
                      name={a.trend === "Improving" ? "trending-up" : a.trend === "Declining" ? "trending-down" : "remove"}
                      size={12}
                      color={a.trend === "Improving" ? "#059669" : a.trend === "Declining" ? "#EF4444" : "#64748B"}
                    />
                  </View>
                </View>
              ))}
              {analyses.filter((a) => a.totalExams === 0).length > 0 && (
                <Text style={{ fontSize: 11, color: c.subtext, marginTop: 8 }}>
                  {analyses.filter((a) => a.totalExams === 0).length} students haven&apos;t taken any exams yet.
                </Text>
              )}
            </View>
          </ScrollView>
        );

      // ── 2. Students ──────────────────────────────────────────────────────────
      case 1:
        return (
          <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>
            {/* Search */}
            <View style={[S.searchBar, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Ionicons name="search-outline" size={16} color={c.subtext} />
              <TextInput
                style={[S.searchInput, { color: c.text }]}
                placeholder="Search by name or ID..."
                placeholderTextColor={c.subtext}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery("")}>
                  <Ionicons name="close" size={16} color={c.subtext} />
                </TouchableOpacity>
              )}
            </View>

            {/* Filter row */}
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 14 }}>
              {["All", "At Risk", "Active"].map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[S.filterChip, { backgroundColor: c.surface, borderColor: c.border }]}
                >
                  <Text style={{ fontSize: 11, fontWeight: "700", color: c.subtext }}>{f}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Student cards */}
            {filteredStudents.map((a) => (
              <TouchableOpacity
                key={a.student.studentId}
                style={[S.studentCard, { backgroundColor: c.card, borderColor: a.atRisk ? "#FCA5A5" : c.border }]}
                onPress={() => { setSelectedStudent(a); setShowStudentModal(true); }}
              >
                <View style={S.studentCardTop}>
                  <View style={[S.studentAvatar, { backgroundColor: a.atRisk ? "#FEE2E2" : c.primary + "20" }]}>
                    <Text style={[S.studentAvatarText, { color: a.atRisk ? "#EF4444" : c.primary }]}>
                      {a.student.firstName[0]}{a.student.surname[0]}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[S.studentName, { color: c.text }]}>
                      {a.student.firstName} {a.student.surname}
                    </Text>
                    <Text style={[S.studentId, { color: c.subtext }]}>
                      ID: {a.student.studentId.slice(0, 14)}...
                    </Text>
                  </View>
                  {a.atRisk && (
                    <View style={S.riskBadge}>
                      <Text style={S.riskBadgeText}>AT RISK</Text>
                    </View>
                  )}
                </View>
                <View style={S.studentCardStats}>
                  {[
                    { label: "Avg Score", value: `${a.avgScore}%`, color: a.avgScore >= 50 ? "#059669" : "#EF4444" },
                    { label: "Exams", value: a.totalExams, color: c.primary },
                    { label: "Traps", value: a.trapsTriggered, color: "#EF4444" },
                    { label: "Sec/Q", value: `${a.avgTimePerQ}s`, color: "#7C3AED" },
                  ].map((s) => (
                    <View key={s.label} style={S.studentStat}>
                      <Text style={[S.studentStatVal, { color: s.color }]}>{s.value}</Text>
                      <Text style={[S.studentStatLabel, { color: c.subtext }]}>{s.label}</Text>
                    </View>
                  ))}
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        );

      // ── 3. Topics Heatmap ────────────────────────────────────────────────────
      case 2:
        return (
          <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[S.panelTitle, { color: c.text }]}>📊 Class Topic Heatmap</Text>
              <Text style={{ fontSize: 11, color: c.subtext, marginBottom: 12 }}>
                Topics where the most students are struggling
              </Text>

              {worstTopics.length === 0 ? (
                <View style={{ alignItems: "center", padding: 20 }}>
                  <Ionicons name="checkmark-done-circle" size={40} color="#059669" />
                  <Text style={[S.emptyText, { color: c.subtext }]}>No class-wide weak topics detected.</Text>
                </View>
              ) : (
                worstTopics.map(([topic, count], i) => {
                  const pct = Math.min((count / Math.max(students.length, 1)) * 100, 100);
                  const col = pct >= 60 ? "#EF4444" : pct >= 30 ? "#F59E0B" : "#059669";
                  return (
                    <View key={topic} style={{ marginBottom: 12 }}>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: c.text }}>{topic}</Text>
                        <Text style={{ fontSize: 12, fontWeight: "700", color: col }}>
                          {count}/{students.length} students
                        </Text>
                      </View>
                      <View style={{ height: 10, backgroundColor: c.border, borderRadius: 5, overflow: "hidden" }}>
                        <View style={{ width: `${pct}%`, height: "100%", backgroundColor: col, borderRadius: 5 }} />
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            {/* Per-subject breakdown */}
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[S.panelTitle, { color: c.text }]}>Subject Performance Averages</Text>
              {(() => {
                const subjectMap: Record<string, number[]> = {};
                analyses.forEach((a) => {
                  // We don't have per-student subject breakdown easily, estimate from weakTopics
                });
                // Just show overall student averages grouped by their trend
                return (
                  <View>
                    {["Improving", "Stable", "Declining"].map((trend) => {
                      const count = analyses.filter((a) => a.trend === trend).length;
                      const pct = analyses.length > 0 ? Math.round((count / analyses.length) * 100) : 0;
                      const col = trend === "Improving" ? "#059669" : trend === "Declining" ? "#EF4444" : "#F59E0B";
                      return (
                        <View key={trend} style={{ marginBottom: 10 }}>
                          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                            <Text style={{ fontSize: 13, fontWeight: "600", color: c.text }}>{trend}</Text>
                            <Text style={{ fontSize: 12, fontWeight: "700", color: col }}>{count} students ({pct}%)</Text>
                          </View>
                          <View style={{ height: 8, backgroundColor: c.border, borderRadius: 4, overflow: "hidden" }}>
                            <View style={{ width: `${pct}%`, height: "100%", backgroundColor: col, borderRadius: 4 }} />
                          </View>
                        </View>
                      );
                    })}
                  </View>
                );
              })()}
            </View>
          </ScrollView>
        );

      // ── 4. Exams / Assignments ───────────────────────────────────────────────
      case 3:
        return (
          <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[S.panelTitle, { color: c.text }]}>📝 Exam Overview</Text>
              <Text style={{ fontSize: 12, color: c.subtext, marginBottom: 12 }}>
                This panel shows aggregated exam data across all students.
              </Text>
              <View style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}>
                {[
                  { label: "Total Exams", value: classStats.totalExams, color: c.primary },
                  { label: "Avg Score", value: `${classStats.classAvg}%`, color: "#059669" },
                  { label: "At Risk", value: atRiskStudents.length, color: "#EF4444" },
                ].map((s) => (
                  <View key={s.label} style={[S.miniStatCard, { backgroundColor: c.surface, borderColor: c.border }]}>
                    <Text style={[S.miniStatVal, { color: s.color }]}>{s.value}</Text>
                    <Text style={[S.miniStatLabel, { color: c.subtext }]}>{s.label}</Text>
                  </View>
                ))}
              </View>

              {/* Score distribution */}
              <Text style={[S.subHeading, { color: c.text }]}>Score Distribution</Text>
              {[
                { range: "90–100%", min: 90, max: 100, color: "#059669" },
                { range: "70–89%", min: 70, max: 90, color: "#10B981" },
                { range: "50–69%", min: 50, max: 70, color: "#F59E0B" },
                { range: "Below 50%", min: 0, max: 50, color: "#EF4444" },
              ].map(({ range, min, max, color }) => {
                const cnt = analyses.filter((a) => a.avgScore >= min && a.avgScore < max).length;
                const pct = analyses.length > 0 ? Math.round((cnt / analyses.length) * 100) : 0;
                return (
                  <View key={range} style={{ marginBottom: 10 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
                      <Text style={{ fontSize: 12, color: c.text }}>{range}</Text>
                      <Text style={{ fontSize: 12, fontWeight: "700", color }}>{cnt} students</Text>
                    </View>
                    <View style={{ height: 8, backgroundColor: c.border, borderRadius: 4, overflow: "hidden" }}>
                      <View style={{ width: `${pct}%`, height: "100%", backgroundColor: color, borderRadius: 4 }} />
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Students needing intervention */}
            {atRiskStudents.length > 0 && (
              <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
                <Text style={[S.panelTitle, { color: c.text }]}>⚠️ Intervention Needed</Text>
                {atRiskStudents.map((a) => (
                  <View key={a.student.studentId} style={[S.alertRow, { borderColor: c.border }]}>
                    <Text style={[S.alertStudentName, { color: c.text }]}>
                      {a.student.firstName} {a.student.surname}
                    </Text>
                    <Text style={{ fontSize: 12, color: "#EF4444", fontWeight: "700" }}>
                      {a.avgScore}% avg
                    </Text>
                    <TouchableOpacity
                      style={[S.sendBtn, { backgroundColor: c.primary }]}
                      onPress={() => { setInterventionTarget(a); setShowInterventionModal(true); }}
                    >
                      <Text style={S.sendBtnText}>Intervene</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        );

      // ── 5. Analytics ─────────────────────────────────────────────────────────
      case 4:
        return (
          <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>
            {/* Class performance trend */}
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[S.panelTitle, { color: c.text }]}>📈 Class Performance Analytics</Text>
              <View style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}>
                {[
                  { label: "Class Average", value: `${classStats.classAvg}%`, color: classStats.classAvg >= 60 ? "#059669" : "#EF4444" },
                  { label: "Pass Rate", value: `${Math.round((analyses.filter((a) => a.avgScore >= 50).length / Math.max(analyses.length, 1)) * 100)}%`, color: "#7C3AED" },
                ].map((s) => (
                  <View key={s.label} style={[S.halfStatCard, { backgroundColor: c.surface, borderColor: c.border }]}>
                    <Text style={[S.statVal, { color: s.color, fontSize: 28 }]}>{s.value}</Text>
                    <Text style={[S.statLabel, { color: c.subtext }]}>{s.label}</Text>
                  </View>
                ))}
              </View>

              <Text style={[S.subHeading, { color: c.text }]}>Trend Distribution</Text>
              {["Improving", "Stable", "Declining", "No data"].map((trend) => {
                const count = analyses.filter((a) => a.trend === trend).length;
                const col = trend === "Improving" ? "#059669" : trend === "Declining" ? "#EF4444" : "#F59E0B";
                return (
                  <View key={trend} style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
                    <Text style={{ fontSize: 13, color: c.text }}>{trend}</Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: col }}>{count}</Text>
                  </View>
                );
              })}
            </View>

            {/* Trap analytics */}
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[S.panelTitle, { color: c.text }]}>🪤 Class Trap Analytics</Text>
              <View style={[S.trapSummaryBox, { backgroundColor: "#FEF3C7" }]}>
                <Text style={{ fontSize: 32, fontWeight: "900", color: "#D97706" }}>
                  {analyses.reduce((a, s) => a + s.trapsTriggered, 0)}
                </Text>
                <Text style={{ fontSize: 11, color: "#92400E", fontWeight: "600" }}>Total Traps Across All Students</Text>
              </View>
              <Text style={[S.subHeading, { color: c.text }]}>Top Problematic Topics</Text>
              {worstTopics.slice(0, 6).map(([topic, count], i) => (
                <View key={topic} style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
                  <Text style={{ fontSize: 12, color: c.text }}>#{i + 1} {topic}</Text>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: "#EF4444" }}>{count} students</Text>
                </View>
              ))}
            </View>

            {/* Weak topics report */}
            <View style={[S.card, { backgroundColor: "#FFF5F5", borderColor: "#FCA5A5" }]}>
              <Text style={[S.panelTitle, { color: "#991B1B" }]}>⚠️ Weak Topics Report</Text>
              {worstTopics.slice(0, 8).map(([topic, count]) => (
                <View key={topic} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <Ionicons name="alert-circle" size={14} color="#EF4444" />
                  <Text style={{ fontSize: 12, color: "#1E293B", flex: 1 }}>{topic}</Text>
                  <Text style={{ fontSize: 11, color: "#EF4444", fontWeight: "700" }}>{count} struggling</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        );

      // ── 6. Interventions ─────────────────────────────────────────────────────
      case 5:
        return (
          <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>
            <View style={[S.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={[S.panelTitle, { color: c.text }]}>🔔 Send Interventions</Text>
              <Text style={{ fontSize: 12, color: c.subtext, marginBottom: 14 }}>
                Select a student to send a personalized message, assignment, or reminder.
              </Text>
              {analyses.map((a) => (
                <View key={a.student.studentId} style={[S.interventionCard, { backgroundColor: c.surface, borderColor: c.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[S.studentName, { color: c.text }]}>
                      {a.student.firstName} {a.student.surname}
                    </Text>
                    <Text style={[S.studentId, { color: c.subtext }]}>
                      Score: {a.avgScore}% · Traps: {a.trapsTriggered}
                    </Text>
                    {a.weakTopics.length > 0 && (
                      <Text style={{ fontSize: 11, color: "#EF4444", marginTop: 2 }}>
                        Weak: {a.weakTopics.slice(0, 2).join(", ")}
                      </Text>
                    )}
                  </View>
                  <TouchableOpacity
                    style={[S.sendBtn, { backgroundColor: a.atRisk ? "#EF4444" : c.primary }]}
                    onPress={() => { setInterventionTarget(a); setShowInterventionModal(true); }}
                  >
                    <Ionicons name="send" size={14} color="#fff" />
                    <Text style={S.sendBtnText}>Send</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </ScrollView>
        );

      default:
        return null;
    }
  };

  return (
    <View style={[S.root, { backgroundColor: c.background }]}>
      {/* ─── Task Bar ─── */}
      <View style={[S.taskBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[S.taskTitle, { color: c.text }]}>Teacher Dashboard</Text>
          <Text style={{ fontSize: 10, color: c.subtext, fontWeight: "600" }}>
            {teacherSchoolName || "School Dashboard"}
          </Text>
        </View>
        <View style={[S.statCard, { backgroundColor: "#D1FAE5", borderColor: "#86EFAC", paddingVertical: 4, width: "auto", gap: 4 }]}>
          <Ionicons name="people" size={12} color="#059669" />
          <Text style={{ fontSize: 12, fontWeight: "800", color: "#059669" }}>{students.length}</Text>
        </View>
      </View>

      {/* ─── Tab Bar ─── */}
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        style={[S.tabBar, { backgroundColor: c.surface, borderBottomColor: c.border }]}
        contentContainerStyle={S.tabBarContent}
      >
        {TABS.map((tab, i) => (
          <TouchableOpacity
            key={tab}
            style={[S.tab, activeTab === i && { borderBottomColor: c.primary, borderBottomWidth: 2 }]}
            onPress={() => setActiveTab(i)}
          >
            <Ionicons
              name={ICONS[i] as any}
              size={14}
              color={activeTab === i ? c.primary : c.subtext}
            />
            <Text style={[S.tabText, { color: activeTab === i ? c.primary : c.subtext }]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* ─── Content ─── */}
      {renderTab()}

      {/* ─── Student Profile Modal ─── */}
      <Modal
        visible={showStudentModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowStudentModal(false)}
      >
        <View style={S.modalBackdrop}>
          <View style={[S.modalCard, { backgroundColor: c.card }]}>
            {selectedStudent && (
              <>
                <View style={S.modalHeader}>
                  <View style={[S.studentAvatar, { backgroundColor: c.primary + "20", width: 44, height: 44, borderRadius: 22 }]}>
                    <Text style={[S.studentAvatarText, { color: c.primary, fontSize: 16 }]}>
                      {selectedStudent.student.firstName[0]}{selectedStudent.student.surname[0]}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[S.panelTitle, { color: c.text, marginBottom: 0 }]}>
                      {selectedStudent.student.firstName} {selectedStudent.student.surname}
                    </Text>
                    <Text style={{ fontSize: 11, color: c.subtext }}>
                      {selectedStudent.student.studentId.slice(0, 16)}...
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setShowStudentModal(false)}>
                    <Ionicons name="close" size={22} color={c.subtext} />
                  </TouchableOpacity>
                </View>

                <ScrollView>
                  {[
                    { label: "Average Score", value: `${selectedStudent.avgScore}%`, color: selectedStudent.avgScore >= 50 ? "#059669" : "#EF4444" },
                    { label: "Exams Taken", value: selectedStudent.totalExams, color: c.primary },
                    { label: "Traps Triggered", value: selectedStudent.trapsTriggered, color: "#EF4444" },
                    { label: "Avg Time / Question", value: `${selectedStudent.avgTimePerQ}s`, color: "#7C3AED" },
                    { label: "Performance Trend", value: selectedStudent.trend, color: "#F59E0B" },
                  ].map((s) => (
                    <View key={s.label} style={[S.profileRow, { borderColor: c.border }]}>
                      <Text style={{ fontSize: 13, color: c.subtext }}>{s.label}</Text>
                      <Text style={{ fontSize: 13, fontWeight: "800", color: s.color }}>{s.value}</Text>
                    </View>
                  ))}

                  {selectedStudent.weakTopics.length > 0 && (
                    <View style={{ marginTop: 12 }}>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: c.text, marginBottom: 8 }}>Weak Topics</Text>
                      {selectedStudent.weakTopics.slice(0, 5).map((t) => (
                        <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 }}>
                          <Ionicons name="alert-circle" size={13} color="#EF4444" />
                          <Text style={{ fontSize: 12, color: c.text }}>{t}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <TouchableOpacity
                    style={[S.sendBtn, { backgroundColor: c.primary, marginTop: 16, justifyContent: "center", flexDirection: "row" }]}
                    onPress={() => {
                      setShowStudentModal(false);
                      setInterventionTarget(selectedStudent);
                      setShowInterventionModal(true);
                    }}
                  >
                    <Ionicons name="send" size={14} color="#fff" />
                    <Text style={[S.sendBtnText, { marginLeft: 6 }]}>Send Intervention</Text>
                  </TouchableOpacity>
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ─── Intervention Modal ─── */}
      <Modal
        visible={showInterventionModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowInterventionModal(false)}
      >
        <View style={S.modalBackdrop}>
          <View style={[S.modalCard, { backgroundColor: c.card }]}>
            <View style={S.modalHeader}>
              <Ionicons name="megaphone" size={22} color={c.primary} />
              <Text style={[S.panelTitle, { color: c.text, flex: 1, marginBottom: 0 }]}>
                Send Intervention
              </Text>
              <TouchableOpacity onPress={() => setShowInterventionModal(false)}>
                <Ionicons name="close" size={22} color={c.subtext} />
              </TouchableOpacity>
            </View>
            {interventionTarget && (
              <Text style={{ fontSize: 12, color: c.subtext, marginBottom: 12 }}>
                To: {interventionTarget.student.firstName} {interventionTarget.student.surname}
              </Text>
            )}
            <TextInput
              style={[S.interventionInput, { borderColor: c.border, color: c.text, backgroundColor: c.surface }]}
              multiline numberOfLines={5}
              placeholder="Type your message, assignment, or reminder..."
              placeholderTextColor={c.subtext}
              value={interventionMsg}
              onChangeText={setInterventionMsg}
            />
            {/* Quick Templates */}
            <Text style={{ fontSize: 11, color: c.subtext, marginBottom: 8, marginTop: 8 }}>Quick templates:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
              {[
                "Please revise your weak topics before the next exam.",
                "Your score is improving! Keep it up.",
                "Please schedule a session to review your mistakes.",
              ].map((tmpl) => (
                <TouchableOpacity
                  key={tmpl}
                  style={[S.templateChip, { backgroundColor: c.surface, borderColor: c.border }]}
                  onPress={() => setInterventionMsg(tmpl)}
                >
                  <Text style={{ fontSize: 11, color: c.subtext }}>{tmpl.slice(0, 40)}...</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={[S.sendBtn, { backgroundColor: c.primary, justifyContent: "center", flexDirection: "row", paddingVertical: 14 }]}
              onPress={sendIntervention}
            >
              <Ionicons name="send" size={16} color="#fff" />
              <Text style={[S.sendBtnText, { marginLeft: 6, fontSize: 15 }]}>Send</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1 },
  taskBar: {
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, elevation: 3,
  },
  taskTitle: { fontSize: 15, fontWeight: "800" },
  welcomeCard: {
    borderRadius: 20, padding: 20, marginBottom: 14,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  welcomeGreeting: { color: "rgba(255,255,255,0.75)", fontSize: 12, fontWeight: "500" },
  welcomeName: { color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 2 },
  logoutBtn: { padding: 8 },
  scroll: { padding: 14, paddingBottom: 40 },
  tabBar: { borderBottomWidth: 1 },
  tabBarContent: { paddingHorizontal: 8 },
  tab: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 12, paddingVertical: 12, marginRight: 2 },
  tabText: { fontSize: 11, fontWeight: "700" },
  card: { borderRadius: 18, padding: 16, borderWidth: 1, marginBottom: 14, elevation: 1 },
  alertCard: { borderRadius: 16, padding: 14, borderWidth: 1, marginBottom: 14 },
  alertHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  alertTitle: { fontSize: 14, fontWeight: "700", color: "#991B1B" },
  alertRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingVertical: 8, borderBottomWidth: 1,
  },
  alertStudentName: { fontSize: 13, fontWeight: "600", flex: 1 },
  alertScore: { fontSize: 12, fontWeight: "700" },
  panelTitle: { fontSize: 15, fontWeight: "800", marginBottom: 12 },
  activityRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  activityAvatar: { width: 38, height: 38, borderRadius: 19, justifyContent: "center", alignItems: "center" },
  activityAvatarText: { fontSize: 12, fontWeight: "800" },
  activityName: { fontSize: 13, fontWeight: "700" },
  activityDetail: { fontSize: 11 },
  trendPill: { width: 26, height: 26, borderRadius: 13, justifyContent: "center", alignItems: "center" },
  statCard: {
    width: "47%", borderRadius: 14, padding: 14, borderWidth: 1,
    alignItems: "center", gap: 4, elevation: 1,
  },
  halfStatCard: { flex: 1, borderRadius: 14, padding: 14, borderWidth: 1, alignItems: "center", gap: 4 },
  statVal: { fontSize: 22, fontWeight: "900" },
  statLabel: { fontSize: 10, fontWeight: "600", textTransform: "uppercase" },
  searchBar: {
    flexDirection: "row", alignItems: "center", gap: 10,
    borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  studentCard: { borderRadius: 16, padding: 14, borderWidth: 1.5, marginBottom: 10, elevation: 1 },
  studentCardTop: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  studentAvatar: { width: 40, height: 40, borderRadius: 20, justifyContent: "center", alignItems: "center" },
  studentAvatarText: { fontSize: 14, fontWeight: "800" },
  studentName: { fontSize: 14, fontWeight: "700" },
  studentId: { fontSize: 11, marginTop: 1 },
  riskBadge: { backgroundColor: "#FEE2E2", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  riskBadgeText: { fontSize: 9, fontWeight: "800", color: "#991B1B" },
  studentCardStats: { flexDirection: "row", justifyContent: "space-around" },
  studentStat: { alignItems: "center", gap: 2 },
  studentStatVal: { fontSize: 15, fontWeight: "900" },
  studentStatLabel: { fontSize: 9, fontWeight: "600", textTransform: "uppercase" },
  miniStatCard: { flex: 1, borderRadius: 12, padding: 12, borderWidth: 1, alignItems: "center", gap: 3 },
  miniStatVal: { fontSize: 18, fontWeight: "900" },
  miniStatLabel: { fontSize: 9, fontWeight: "600", textTransform: "uppercase" },
  subHeading: { fontSize: 13, fontWeight: "800", marginBottom: 10, marginTop: 6 },
  trapSummaryBox: { borderRadius: 14, padding: 16, alignItems: "center", marginBottom: 14, gap: 4 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", gap: 14, padding: 30 },
  emptyText: { fontSize: 14, textAlign: "center", lineHeight: 22 },
  interventionCard: {
    flexDirection: "row", alignItems: "center", gap: 10,
    borderRadius: 12, padding: 12, borderWidth: 1, marginBottom: 10,
  },
  interventionInput: {
    borderWidth: 1.5, borderRadius: 12, padding: 14, fontSize: 14,
    lineHeight: 22, minHeight: 100, textAlignVertical: "top",
  },
  sendBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
  },
  sendBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  templateChip: {
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 20,
    borderWidth: 1, marginRight: 8,
  },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalCard: { borderRadius: 24, padding: 22, maxHeight: "80%", elevation: 10 },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 14 },
  profileRow: {
    flexDirection: "row", justifyContent: "space-between",
    paddingVertical: 10, borderBottomWidth: 1,
  },
});
