import React, { useState, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  ActivityIndicator,
  Switch,
  Alert,
  Image,
  Dimensions
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";

const { width } = Dimensions.get("window");

export default function AppIndex() {
  const todayDate = new Date().toISOString().split("T")[0];

  // Auth State
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionUser, setSessionUser] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Mutations
  const loginMutation = useMutation(api.auth.login);
  const createTrip = useMutation(api.trips.createTrip);
  const startTrip = useMutation(api.trips.startTrip);
  const completeTrip = useMutation(api.trips.completeTrip);
  const boardStudent = useMutation(api.studentTrips.boardStudent);
  const dropoffStudent = useMutation(api.studentTrips.dropoffStudent);
  const updateStudentStatus = useMutation(api.studentTrips.updateStudentStatus);
  const reportAbsence = useMutation(api.absences.report);

  // Queries (Conditional upon login role)
  // 1. Me query (loads role-specific details)
  const me = useQuery(
    api.users.getMe,
    isAuthenticated && sessionUser ? { email: sessionUser.email } : "skip"
  );

  // 2. Driver-specific queries
  const driverId = me?.driverRecord?._id;
  const schoolId = me?.schoolId;

  const driverTrips = useQuery(
    api.trips.getTodayForDriver,
    driverId ? { driverId, date: todayDate } : "skip"
  );

  const activeTrip = driverTrips?.find(t => t.status === "active" || t.status === "scheduled");
  const tripStudents = useQuery(
    api.studentTrips.getStudentsForTrip,
    activeTrip ? { tripId: activeTrip._id } : "skip"
  );

  const routes = useQuery(
    api.routes.listRoutes,
    schoolId ? { schoolId } : "skip"
  );

  const vehicles = useQuery(
    api.vehicles.listVehicles,
    schoolId ? { schoolId } : "skip"
  );

  // 3. Parent-specific queries
  const parentStudents = useQuery(
    api.students.listForParent,
    me && me.roles.includes("parent") ? { parentId: me._id } : "skip"
  );

  const parentInvoices = useQuery(
    api.invoices.listForParent,
    me && me.roles.includes("parent") ? { parentId: me._id } : "skip"
  );

  // Parent visual UI state
  const [selectedChildId, setSelectedChildId] = useState<string>("");
  const [absenceReason, setAbsenceReason] = useState("Cita médica");
  const [absenceReported, setAbsenceReported] = useState(false);

  // Stripe & Payment Sheet State (Parent UI)
  const createPaymentIntent = useAction(api.stripe.createPaymentIntent);
  const registerOnlinePayment = useMutation(api.payments.registerOnlinePayment);

  const [paymentInvoice, setPaymentInvoice] = useState<any>(null);
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [cardName, setCardName] = useState("");
  const [paymentStep, setPaymentStep] = useState<"idle" | "form" | "processing" | "success" | "error">("idle");
  const [paymentProgressText, setPaymentProgressText] = useState("");
  const [paymentError, setPaymentError] = useState("");

  // Driver balance and tickets (Phase 9)
  const [driverSubTab, setDriverSubTab] = useState<"route" | "balance">("route");
  const driverBalanceData = useQuery(
    api.payouts.getDriverBalance,
    isAuthenticated && me && me.roles.includes("driver") ? { userId: me._id } : "skip"
  );

  // QR Scanning Simulator State (Driver UI)
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [scannerMsg, setScannerMsg] = useState("");
  const [scannerSuccess, setScannerSuccess] = useState<boolean | null>(null);

  // Active student detail modal (Driver UI)
  const [selectedStudent, setSelectedStudent] = useState<any>(null);

  // Live Map Simulation coordinates (Parent UI)
  const [busLatitude, setBusLatitude] = useState(18.4861);
  const [busLongitude, setBusLongitude] = useState(-69.9312);
  const [simulatedEta, setSimulatedEta] = useState(12);

  // Child specifics (Phase 10)
  const getOrCreateDailyPass = useMutation(api.qr.getOrCreateDailyPass);
  const reportLocation = useMutation(api.gps.reportLocation);
  
  const activeStudentTrip = useQuery(
    api.studentTrips.getActiveTripForStudent,
    isAuthenticated && me && me.roles.includes("child") && me.studentRecord ? { studentId: me.studentRecord._id } : "skip"
  );

  const [childQrCode, setChildQrCode] = useState<any>(null);
  const [childEmitting, setChildEmitting] = useState(false);
  const [simulatedChildLat, setSimulatedChildLat] = useState(18.4861);
  const [simulatedChildLng, setSimulatedChildLng] = useState(-69.9312);

  // Parent Resolved Hibrid Location (Phase 10)
  const parentActiveTrip = useQuery(
    api.studentTrips.getActiveTripForStudent,
    isAuthenticated && me && me.roles.includes("parent") && selectedChildId ? { studentId: selectedChildId as Id<"students"> } : "skip"
  );

  const parentResolvedLocation = useQuery(
    api.gps.getChildActiveLocation,
    isAuthenticated && me && me.roles.includes("parent") && parentActiveTrip ? { studentTripId: parentActiveTrip._id } : "skip"
  );

  const parentActiveAlert = useQuery(
    api.alerts.getActiveAlertForStudent,
    isAuthenticated && me && me.roles.includes("parent") && parentActiveTrip ? { studentTripId: parentActiveTrip._id } : "skip"
  );

  // Simulating real-time school bus movement along route coordinates for parent map
  useEffect(() => {
    let interval: any;
    if (isAuthenticated && me?.roles.includes("parent")) {
      const stops = [
        { lat: 18.4861, lng: -69.9312, eta: 12 },
        { lat: 18.4754, lng: -69.9405, eta: 8 },
        { lat: 18.4682, lng: -69.9348, eta: 4 },
        { lat: 18.4735, lng: -69.9295, eta: 1 },
      ];
      let step = 0;
      interval = setInterval(() => {
        const nextStop = stops[step % stops.length];
        setBusLatitude(nextStop.lat);
        setBusLongitude(nextStop.lng);
        setSimulatedEta(nextStop.eta);
        step++;
      }, 5000);
    }
    return () => clearInterval(interval);
  }, [isAuthenticated, me]);

  // Fetch/Create child daily QR code pass
  useEffect(() => {
    if (isAuthenticated && me?.roles.includes("child") && me.studentRecord) {
      getOrCreateDailyPass({ studentId: me.studentRecord._id, date: todayDate })
        .then(setChildQrCode)
        .catch((err) => console.error("Error creating child pass:", err));
    }
  }, [isAuthenticated, me, todayDate]);

  // Emit dynamic child GPS coordinates when status is boarded or in_transit
  useEffect(() => {
    let interval: any;
    if (
      isAuthenticated &&
      me?.roles.includes("child") &&
      activeStudentTrip &&
      (activeStudentTrip.status === "boarded" || activeStudentTrip.status === "in_transit")
    ) {
      setChildEmitting(true);
      
      const path = [
        { lat: 18.4754, lng: -69.9405 }, // Stop 2
        { lat: 18.4712, lng: -69.9372 },
        { lat: 18.4682, lng: -69.9348 }, // Stop 3
        { lat: 18.4705, lng: -69.9322 },
        { lat: 18.4735, lng: -69.9295 }, // School
      ];
      let idx = 0;

      interval = setInterval(() => {
        const nextCoord = path[idx % path.length];
        setSimulatedChildLat(nextCoord.lat);
        setSimulatedChildLng(nextCoord.lng);

        reportLocation({
          tripId: activeStudentTrip.tripId,
          studentTripId: activeStudentTrip._id,
          sourceType: "child_phone",
          latitude: nextCoord.lat,
          longitude: nextCoord.lng,
          accuracyMeters: 4.5,
          speedKmh: 28,
          heading: 120,
          batteryLevel: 94,
        }).catch((err) => console.error("Error reporting child location:", err));

        idx++;
      }, 8000);
    } else {
      setChildEmitting(false);
    }
    return () => clearInterval(interval);
  }, [isAuthenticated, me, activeStudentTrip]);

  // Set default selected child once parentStudents load
  useEffect(() => {
    if (parentStudents && parentStudents.length > 0 && !selectedChildId) {
      setSelectedChildId(parentStudents[0]._id);
    }
  }, [parentStudents]);

  const handleLogin = async () => {
    if (!email || !password) {
      setErrorMsg("Completa todos los campos");
      return;
    }
    setLoading(true);
    setErrorMsg("");

    try {
      const user = await loginMutation({
        email: email.trim(),
        password: password,
      });

      setSessionUser(user);
      setIsAuthenticated(true);
    } catch (err: any) {
      setErrorMsg(err.message || "Credenciales incorrectas");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setSessionUser(null);
    setEmail("");
    setPassword("");
  };

  // ----------------- DRIVER ACTIONS -----------------

  const handleCreateTodayTrip = async (direction: "morning_school" | "afternoon_home") => {
    if (!schoolId || !driverId || !routes || routes.length === 0 || !vehicles || vehicles.length === 0) {
      Alert.alert("Error", "Falta información del colegio para programar ruta.");
      return;
    }

    try {
      await createTrip({
        schoolId,
        routeId: routes[0]._id,
        driverId,
        vehicleId: vehicles[0]._id,
        direction,
        tripDate: todayDate,
      });
      Alert.alert("Éxito", "Ruta de hoy programada correctamente.");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Error al crear viaje");
    }
  };

  const handleStartRoute = async () => {
    if (!activeTrip) return;
    try {
      await startTrip({ tripId: activeTrip._id });
      Alert.alert("📡 En Línea", "¡Ruta iniciada! Compartiendo ubicación en tiempo real.");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Error al iniciar ruta");
    }
  };

  const handleCompleteRoute = async () => {
    if (!activeTrip) return;
    try {
      await completeTrip({ tripId: activeTrip._id });
      Alert.alert("🏁 Completado", "¡Ruta finalizada con éxito!");
    } catch (err: any) {
      Alert.alert("Error", err.message || "Error al finalizar ruta");
    }
  };

  const handleBoardStudent = async (studentTripId: string, name: string) => {
    if (!me) return;
    try {
      await boardStudent({
        studentTripId: studentTripId as Id<"studentTrips">,
        scanActorType: "driver",
        scannedByUserId: me._id,
      });
      setSelectedStudent(null);
      Alert.alert("✅ Abordado", `${name} ha subido al autobús.`);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Error al abordar");
    }
  };

  const handleDropoffStudent = async (studentTripId: string, name: string) => {
    if (!me) return;
    try {
      await dropoffStudent({
        studentTripId: studentTripId as Id<"studentTrips">,
        confirmedByUserId: me._id,
        confirmationMethod: "manual",
      });
      setSelectedStudent(null);
      Alert.alert("🏫 Llegada", `${name} entregado de forma segura.`);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Error al confirmar llegada");
    }
  };

  const handleMarkAbsent = async (studentTripId: string, name: string) => {
    if (!me) return;
    try {
      await updateStudentStatus({
        studentTripId: studentTripId as Id<"studentTrips">,
        status: "absent_reported",
      });
      setSelectedStudent(null);
      Alert.alert("🚫 Ausencia", `${name} marcado como inasistente.`);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Error al actualizar");
    }
  };

  // Simulate scanning a dynamic QR code daily pass
  const simulateQRScan = async (student: any) => {
    if (!student || !me) return;
    setShowQRScanner(false);
    setScannerMsg("Escaneando código QR...");
    setScannerSuccess(null);

    // Simulate delay
    setTimeout(async () => {
      try {
        if (student.status === "absent_reported") {
          setScannerSuccess(false);
          setScannerMsg(`¡Error QR! ${student.studentName} tiene reporte de ausencia hoy.`);
          return;
        }

        if (student.status === "pending_boarding") {
          await boardStudent({
            studentTripId: student._id,
            scanActorType: "child",
            scannedByUserId: me._id,
          });
          setScannerSuccess(true);
          setScannerMsg(`✅ Subida Exitosa: ${student.studentName} ha abordado.`);
        } else if (student.status === "boarded") {
          await dropoffStudent({
            studentTripId: student._id,
            confirmedByUserId: me._id,
            confirmationMethod: "child_qr",
          });
          setScannerSuccess(true);
          setScannerMsg(`✅ Descenso Exitoso: ${student.studentName} ha llegado.`);
        } else {
          setScannerSuccess(false);
          setScannerMsg(`¡Código QR ya procesado anteriormente!`);
        }
      } catch (err: any) {
        setScannerSuccess(false);
        setScannerMsg(`Error: ${err.message || "QR Inválido"}`);
      }
    }, 1500);
  };

  // ----------------- PARENT ACTIONS -----------------

  const handleReportAbsenceSubmit = async () => {
    if (!selectedChildId || !me || !me.schoolId) return;

    try {
      await reportAbsence({
        schoolId: me.schoolId,
        studentId: selectedChildId as Id<"students">,
        parentId: me._id,
        absenceDate: todayDate,
        reason: absenceReason,
      });

      setAbsenceReported(true);
      Alert.alert("Enviado", "La justificación de ausencia se ha enviado y actualizado en la lista del chofer.");
      setTimeout(() => setAbsenceReported(false), 5000);
    } catch (err: any) {
      Alert.alert("Error", err.message || "Error al reportar inasistencia");
    }
  };

  // ----------------- STRIPE PAYMENT ACTIONS -----------------

  const handleInitiatePayment = (invoice: any) => {
    setPaymentInvoice(invoice);
    setCardNumber("");
    setCardExpiry("");
    setCardCvv("");
    setCardName("");
    setPaymentError("");
    setPaymentStep("form");
  };

  const handleCardNumberChange = (text: string) => {
    const cleaned = text.replace(/\D/g, "").substring(0, 16);
    const formatted = cleaned.replace(/(\d{4})(?=\d)/g, "$1 ");
    setCardNumber(formatted);
  };

  const handleCardExpiryChange = (text: string) => {
    const cleaned = text.replace(/\D/g, "").substring(0, 4);
    let formatted = cleaned;
    if (cleaned.length > 2) {
      formatted = cleaned.substring(0, 2) + "/" + cleaned.substring(2);
    }
    setCardExpiry(formatted);
  };

  const handleCardCvvChange = (text: string) => {
    const cleaned = text.replace(/\D/g, "").substring(0, 4);
    setCardCvv(cleaned);
  };

  const handleConfirmPaymentSubmit = async () => {
    if (!me) {
      setPaymentError("Sesión de usuario no válida");
      return;
    }

    if (!cardNumber || !cardExpiry || !cardCvv || !cardName) {
      setPaymentError("Completa todos los campos de la tarjeta");
      return;
    }
    
    if (cardNumber.replace(/\s/g, "").length < 16) {
      setPaymentError("Número de tarjeta incompleto");
      return;
    }

    if (cardExpiry.length < 5) {
      setPaymentError("Fecha de expiración incompleta");
      return;
    }

    if (cardCvv.length < 3) {
      setPaymentError("Código de seguridad CVV incompleto");
      return;
    }

    setPaymentStep("processing");
    setPaymentProgressText("Conectando con Stripe...");
    setPaymentError("");

    try {
      // 1. Call Convex action to create Stripe payment intent
      const res = await createPaymentIntent({ invoiceId: paymentInvoice._id });
      
      setPaymentProgressText("Verificando tarjeta con el banco...");
      await new Promise((resolve) => setTimeout(resolve, 1500));

      setPaymentProgressText("Aprobando transacción segura...");
      await new Promise((resolve) => setTimeout(resolve, 1200));

      // 2. Perform DB update (calls our registerOnlinePayment mutation)
      await registerOnlinePayment({
        schoolId: paymentInvoice.schoolId,
        invoiceId: paymentInvoice._id,
        parentId: me._id,
        amount: paymentInvoice.amount,
        currency: paymentInvoice.currency || "DOP",
        paymentIntentId: res.paymentIntentId,
      });

      setPaymentStep("success");
    } catch (err: any) {
      setPaymentStep("error");
      setPaymentError(err.message || "Error al procesar el pago");
    }
  };

  // Loading indicator for me query
  if (isAuthenticated && !me) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color="#2563EB" />
        <Text style={{ color: "#9CA3AF", marginTop: 10 }}>Cargando perfil Trakido...</Text>
      </View>
    );
  }

  // ----------------- RENDER LOGIN -----------------
  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.loginContainer}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 20 }}>
          {/* Logo element */}
          <View style={styles.logoCircle}>
            <Text style={styles.logoLetter}>T</Text>
          </View>
          <Text style={styles.loginTitle}>Trakido Mobile</Text>
          <Text style={styles.loginSubtitle}>"Control en tiempo real, tranquilidad total."</Text>

          {/* Quick seeded profiles helpers */}
          <View style={styles.helperBox}>
            <Text style={styles.helperHeader}>Perfiles de Prueba Seedeados:</Text>
            <TouchableOpacity
              style={styles.helperRow}
              onPress={() => {
                setEmail("chofer@trakido.com");
                setPassword("trakido123");
              }}
            >
              <Text style={styles.helperEmoji}>🚌</Text>
              <Text style={styles.helperText}>Chofer: chofer@trakido.com</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.helperRow}
              onPress={() => {
                setEmail("padre@trakido.com");
                setPassword("trakido123");
              }}
            >
              <Text style={styles.helperEmoji}>👨‍👩‍👦</Text>
              <Text style={styles.helperText}>Padre: padre@trakido.com</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.helperRow}
              onPress={() => {
                setEmail("nino@trakido.com");
                setPassword("trakido123");
              }}
            >
              <Text style={styles.helperEmoji}>👶</Text>
              <Text style={styles.helperText}>Niño (Estudiante): nino@trakido.com</Text>
            </TouchableOpacity>
          </View>

          {errorMsg ? (
            <View style={styles.errorBadge}>
              <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
            </View>
          ) : null}

          {/* Forms */}
          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Correo Electrónico</Text>
            <TextInput
              style={styles.input}
              placeholder="chofer@trakido.com / padre@trakido.com"
              placeholderTextColor="#4B5563"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.inputLabel}>Contraseña</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor="#4B5563"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <TouchableOpacity style={styles.loginButton} onPress={handleLogin} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.loginButtonText}>Ingresar a la App</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const isDriver = me?.roles?.includes("driver");

  // ----------------- RENDER DRIVER SUITE -----------------
  if (isDriver && me) {
    return (
      <SafeAreaView style={styles.driverContainer}>
        {/* Header Toolbar */}
        <View style={styles.mobileHeader}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={styles.headerAvatar}>
              <Text style={{ color: "white", fontWeight: "bold" }}>🚌</Text>
            </View>
            <View style={{ marginLeft: 10 }}>
              <Text style={styles.headerTitle}>{me.fullName}</Text>
              <Text style={styles.headerSubtitle}>Chofer Autorizado</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutBtnText}>Salir</Text>
          </TouchableOpacity>
        </View>

        {/* Subtabs Selector (Phase 9) */}
        <View style={styles.driverSubtabBox}>
          <TouchableOpacity
            style={[styles.driverSubtabBtn, driverSubTab === "route" && styles.driverSubtabBtnActive]}
            onPress={() => setDriverSubTab("route")}
          >
            <Text style={[styles.driverSubtabText, driverSubTab === "route" && styles.driverSubtabTextActive]}>
              🚌 Ruta del Día
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.driverSubtabBtn, driverSubTab === "balance" && styles.driverSubtabBtnActive]}
            onPress={() => setDriverSubTab("balance")}
          >
            <Text style={[styles.driverSubtabText, driverSubTab === "balance" && styles.driverSubtabTextActive]}>
              💳 Ganancias
            </Text>
          </TouchableOpacity>
        </View>

        {driverSubTab === "balance" ? (
          <ScrollView contentContainerStyle={{ padding: 15 }}>
            {/* Earnings Stats Cards */}
            <View style={styles.earningsGrid}>
              <View style={[styles.earningsCard, { borderColor: "rgba(37, 99, 235, 0.3)" }]}>
                <Text style={styles.earningsCardLabel}>BALANCE PENDIENTE</Text>
                <Text style={[styles.earningsCardValue, { color: "#3B82F6" }]}>
                  RD$ {driverBalanceData?.pendingBalance?.toLocaleString() || "0"}
                </Text>
                <Text style={styles.earningsCardMuted}>Por liquidar por colegio</Text>
              </View>
              <View style={[styles.earningsCard, { borderColor: "rgba(34, 197, 94, 0.3)" }]}>
                <Text style={styles.earningsCardLabel}>HISTÓRICO COBRADO</Text>
                <Text style={[styles.earningsCardValue, { color: "#22C55E" }]}>
                  RD$ {driverBalanceData?.paidBalance?.toLocaleString() || "0"}
                </Text>
                <Text style={styles.earningsCardMuted}>Acreditado en caja</Text>
              </View>
            </View>

            {/* Total earnings banner */}
            <View style={styles.totalEarningsBanner}>
              <Text style={{ color: "#9CA3AF", fontSize: 11, fontWeight: "bold" }}>TOTAL HISTÓRICO GANADO</Text>
              <Text style={{ color: "white", fontSize: 20, fontWeight: "bold", marginTop: 4 }}>
                RD$ {driverBalanceData?.totalEarnings?.toLocaleString() || "0"} DOP
              </Text>
            </View>

            {/* Tickets list */}
            <View style={{ marginTop: 20 }}>
              <Text style={styles.manifestTitle}>📋 HISTORIAL DE VIAJES ({driverBalanceData?.ticketsCount || 0})</Text>
              
              {driverBalanceData?.tickets && driverBalanceData.tickets.length > 0 ? (
                driverBalanceData.tickets.map((t: any) => {
                  let statusColor = "#FACC15";
                  let statusText = "Pendiente";
                  if (t.status === "paid") {
                    statusColor = "#22C55E";
                    statusText = "Liquidado";
                  } else if (t.status === "rejected") {
                    statusColor = "#EF4444";
                    statusText = "Rechazado";
                  }

                  return (
                    <View key={t._id} style={styles.ticketRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.ticketDesc}>{t.routeName}</Text>
                        <Text style={styles.ticketMeta}>
                          {t.tripDate} • {t.direction}
                        </Text>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={styles.ticketAmount}>+ RD$ {t.amount}</Text>
                        <Text style={[styles.ticketStatus, { color: statusColor }]}>
                          {statusText}
                        </Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <View style={styles.emptyManifest}>
                  <Text style={{ color: "#9CA3AF", textAlign: "center", fontStyle: "italic" }}>
                    No hay viajes registrados aún.
                  </Text>
                </View>
              )}
            </View>
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ padding: 15 }}>
          {/* Active Trip Info Box */}
          {!activeTrip ? (
            <View style={styles.tripEmptyCard}>
              <Text style={styles.emptyHeader}>No hay rutas activas para hoy</Text>
              <Text style={styles.emptyText}>Programa tu bitácora de transporte escolar de hoy:</Text>
              
              <View style={{ flexDirection: "row", gap: 10, marginTop: 15, width: "100%" }}>
                <TouchableOpacity
                  style={[styles.actionBtn, { flex: 1, backgroundColor: "#2563EB" }]}
                  onPress={() => handleCreateTodayTrip("morning_school")}
                >
                  <Text style={styles.actionBtnText}>☀️ Ruta Mañana</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionBtn, { flex: 1, backgroundColor: "#1E40AF" }]}
                  onPress={() => handleCreateTodayTrip("afternoon_home")}
                >
                  <Text style={styles.actionBtnText}>🌙 Ruta Tarde</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.tripActiveCard}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View>
                  <Text style={styles.activeTripLabel}>VIAJE PROGRAMADO HOY</Text>
                  <Text style={styles.activeTripName}>{routes?.[0]?.name || "Cargando Ruta..."}</Text>
                  <Text style={styles.activeTripDetails}>
                    Placa Bus: {vehicles?.[0]?.plateNumber || "Cargando..."} | Sentido: {activeTrip.direction === "morning_school" ? "Ida al Colegio" : "Vuelta a Casa"}
                  </Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: activeTrip.status === "active" ? "#22C55E20" : "#FACC1520" }]}>
                  <Text style={{ color: activeTrip.status === "active" ? "#22C55E" : "#FACC15", fontWeight: "bold", fontSize: 11 }}>
                    {activeTrip.status === "active" ? "EN MARCHA" : "RESERVADO"}
                  </Text>
                </View>
              </View>

              {/* Trip Action Button */}
              {activeTrip.status === "scheduled" ? (
                <TouchableOpacity style={styles.startTripBtn} onPress={handleStartRoute}>
                  <Text style={styles.startTripText}>🚀 INICIAR RECORRIDO</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.endTripBtn} onPress={handleCompleteRoute}>
                  <Text style={styles.endTripText}>🏁 FINALIZAR RECORRIDO</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* QR Scan Simulator Panel */}
          {activeTrip && tripStudents && tripStudents.length > 0 && (
            <View style={styles.qrSimulatorBox}>
              <Text style={styles.qrSimulatorHeader}>⚡ SIMULADOR ESCANER QR DIARIO</Text>
              <Text style={styles.qrSimulatorText}>
                Selecciona un estudiante para simular el escaneo de su pase QR dinámico:
              </Text>
              
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                {tripStudents.map((st) => (
                  <TouchableOpacity
                    key={st._id}
                    style={styles.qrStudentPill}
                    onPress={() => simulateQRScan(st)}
                  >
                    <Text style={styles.qrPillText}>📱 {st.studentName}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* QR Scan feedback alert */}
              {scannerMsg ? (
                <View style={[styles.scannerResult, { 
                  borderColor: scannerSuccess === true ? "#22C55E" : scannerSuccess === false ? "#EF4444" : "#3B82F6",
                  backgroundColor: "rgba(14, 23, 43, 0.9)"
                }]}>
                  <Text style={{ color: "white", fontWeight: "bold", textAlign: "center" }}>
                    {scannerMsg}
                  </Text>
                </View>
              ) : null}
            </View>
          )}

          {/* Boarding Manifest header */}
          {activeTrip && (
            <View style={{ marginTop: 20 }}>
              <Text style={styles.manifestTitle}>📋 PASAJEROS DE HOY ({tripStudents?.length || 0})</Text>
              
              {tripStudents && tripStudents.length > 0 ? (
                tripStudents.map((st) => {
                  let badgeColor = "#FACC15";
                  let badgeText = "Pendiente";
                  if (st.status === "boarded") {
                    badgeColor = "#2563EB";
                    badgeText = "En bus";
                  } else if (st.status === "completed") {
                    badgeColor = "#22C55E";
                    badgeText = "Entregado";
                  } else if (st.status === "absent_reported") {
                    badgeColor = "#9CA3AF";
                    badgeText = "Ausente";
                  }

                  return (
                    <TouchableOpacity
                      key={st._id}
                      style={styles.studentManifestRow}
                      onPress={() => setSelectedStudent(st)}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center" }}>
                        <View style={styles.studentAvatarCircle}>
                          <Text style={{ fontWeight: "bold", color: "white" }}>
                            {st.studentName.charAt(0)}
                          </Text>
                        </View>
                        <View style={{ marginLeft: 10 }}>
                          <Text style={styles.studentManifestName}>{st.studentName}</Text>
                          <Text style={styles.studentManifestStop}>📍 Parada: {st.stopName}</Text>
                        </View>
                      </View>
                      <View style={[styles.badge, { borderColor: badgeColor, borderWidth: 1 }]}>
                        <Text style={{ color: badgeColor, fontSize: 11, fontWeight: "bold" }}>{badgeText}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              ) : (
                <View style={styles.emptyManifest}>
                  <Text style={{ color: "#9CA3AF", textAlign: "center" }}>Cargando manifiesto de estudiantes asignados...</Text>
                </View>
              )}
            </View>
          )}
        </ScrollView>)}

        {/* Action Detail sheet for selected student */}
        {selectedStudent && (
          <View style={styles.sheetOverlay}>
            <View style={styles.sheetContent}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{selectedStudent.studentName}</Text>
                <TouchableOpacity onPress={() => setSelectedStudent(null)}>
                  <Text style={styles.closeSheetBtn}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.sheetLabel}>📍 PARADA ASIGNADA:</Text>
              <Text style={styles.sheetValue}>{selectedStudent.stopName} (Estimado: {selectedStudent.expectedTime} AM)</Text>

              <Text style={styles.sheetLabel}>ESTADO DE ABORDAJE ACTUAL:</Text>
              <Text style={[styles.sheetValue, { fontWeight: "bold", color: "#FACC15" }]}>
                {selectedStudent.status.toUpperCase()}
              </Text>

              <View style={styles.sheetActionsContainer}>
                <TouchableOpacity
                  style={[styles.sheetActionBtn, { backgroundColor: "#2563EB" }]}
                  onPress={() => handleBoardStudent(selectedStudent._id, selectedStudent.studentName)}
                >
                  <Text style={styles.sheetActionBtnText}>✅ Marcar Abordado</Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[styles.sheetActionBtn, { backgroundColor: "#22C55E" }]}
                  onPress={() => handleDropoffStudent(selectedStudent._id, selectedStudent.studentName)}
                >
                  <Text style={styles.sheetActionBtnText}>🏫 Confirmar Llegada</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.sheetActionBtn, { backgroundColor: "#EF4444" }]}
                  onPress={() => handleMarkAbsent(selectedStudent._id, selectedStudent.studentName)}
                >
                  <Text style={styles.sheetActionBtnText}>🚫 Reportar Ausencia</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </SafeAreaView>
    );
  }

  const isChild = me?.roles?.includes("child");

  // ----------------- RENDER CHILD (STUDENT) SUITE -----------------
  if (isChild && me) {
    const sName = me.studentRecord?.fullName || me.fullName;
    const tripStatus = activeStudentTrip?.status || "none";
    
    let statusEmoji = "🏠";
    let statusTitle = "¡Hola " + sName.split(" ")[0] + "! 👋";
    let statusText = "Hoy estás en casa. Esperando que tu transporte sea programado.";
    let statusColor = "#9CA3AF";
    let statusCardBg = "#1F2937";
    let animationName = "idle";

    if (tripStatus === "pending_boarding") {
      statusEmoji = "⏰";
      statusTitle = "¡Autobús programado! 🚌";
      statusText = "Tu conductor está alistando el bus. Prepara tu mochila y tu pase QR.";
      statusColor = "#FACC15";
      statusCardBg = "rgba(250, 204, 21, 0.1)";
      animationName = "waiting";
    } else if (tripStatus === "boarded" || tripStatus === "in_transit") {
      statusEmoji = "🚌";
      statusTitle = "¡De camino al colegio! 🎒";
      statusText = "Estás a bordo. ¡Disfruta el viaje y comparte momentos lúdicos con tus amigos!";
      statusColor = "#3B82F6";
      statusCardBg = "rgba(59, 130, 246, 0.1)";
      animationName = "transit";
    } else if (tripStatus === "completed") {
      statusEmoji = "🏫";
      statusTitle = "¡Llegamos al Colegio! 🎉";
      statusText = "Has llegado sano y salvo a tu destino. ¡Que tengas un día grandioso de aprendizaje!";
      statusColor = "#10B981";
      statusCardBg = "rgba(16, 185, 129, 0.1)";
      animationName = "completed";
    } else if (tripStatus === "absent_reported") {
      statusEmoji = "📅";
      statusTitle = "Inasistencia Reportada";
      statusText = "Hoy reportaste que no tomarás el transporte escolar. ¡Nos vemos en el próximo viaje!";
      statusColor = "#EC4899";
      statusCardBg = "rgba(236, 72, 153, 0.1)";
      animationName = "absent";
    }

    return (
      <SafeAreaView style={styles.childContainer}>
        {/* Header Toolbar */}
        <View style={styles.mobileHeader}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View style={styles.headerAvatarChild}>
              <Text style={{ color: "white", fontWeight: "bold" }}>👶</Text>
            </View>
            <View style={{ marginLeft: 10 }}>
              <Text style={styles.headerTitle}>{sName}</Text>
              <Text style={styles.headerSubtitle}>Portal Estudiante</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutBtnText}>Salir</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ padding: 15 }}>
          
          {/* Lúdico Travel Indicator Panel */}
          <View style={[styles.childStatusCard, { backgroundColor: statusCardBg, borderColor: statusColor }]}>
            <View style={styles.childEmojiCircle}>
              <Text style={{ fontSize: 40 }}>{statusEmoji}</Text>
            </View>
            <Text style={[styles.childStatusTitle, { color: statusColor }]}>{statusTitle}</Text>
            <Text style={styles.childStatusDesc}>{statusText}</Text>

            {/* Micro-animations or progress indicators */}
            {animationName === "waiting" && (
              <View style={styles.animationTrack}>
                <View style={[styles.animationPulse, { backgroundColor: "#FACC15" }]} />
                <Text style={{ color: "#FACC15", fontSize: 11, fontWeight: "bold", marginLeft: 8 }}>Esperando Autobús...</Text>
              </View>
            )}
            
            {animationName === "transit" && (
              <View style={styles.animationTrack}>
                <View style={[styles.animationBusProgress, { width: "65%" }]}>
                  <Text style={{ fontSize: 11 }}>🚌💨</Text>
                </View>
                {childEmitting && (
                  <View style={styles.gpsSignalBadge}>
                    <Text style={styles.gpsSignalBadgeText}>📡 GPS Activo</Text>
                  </View>
                )}
              </View>
            )}

            {animationName === "completed" && (
              <View style={styles.confettiBanner}>
                <Text style={styles.confettiText}>✨🎈 ¡TEN UN EXCELENTE DÍA! 🎒🎓</Text>
              </View>
            )}
          </View>

          {/* Daily Dynamic QR Pass */}
          <View style={styles.qrPassBox}>
            <Text style={styles.qrPassTitle}>🎫 PASE QR DIARIO DE ABORDAJE</Text>
            <Text style={styles.qrPassSubtitle}>
              Muestra este código al conductor al subir y bajar del autobús escolar.
            </Text>

            {childQrCode ? (
              <View style={styles.qrContainer}>
                {/* Lúdico border and premium QR render mockup */}
                <View style={styles.qrBadgeFrame}>
                  <Text style={styles.qrHeaderTag}>Trakido SafePass</Text>
                  <View style={styles.qrBarcodeGraphic}>
                    <View style={{ flexDirection: "column", gap: 3, padding: 12, backgroundColor: "white", borderRadius: 8 }}>
                      <View style={{ flexDirection: "row", gap: 3 }}>
                        <View style={{ width: 30, height: 30, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 10, height: 10, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 20, height: 10, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 30, height: 30, backgroundColor: "#0B1220" }} />
                      </View>
                      <View style={{ flexDirection: "row", gap: 3, marginTop: 3 }}>
                        <View style={{ width: 10, height: 20, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 30, height: 10, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 20, height: 20, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 10, height: 10, backgroundColor: "#0B1220" }} />
                      </View>
                      <View style={{ flexDirection: "row", gap: 3, marginTop: 3 }}>
                        <View style={{ width: 30, height: 30, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 20, height: 10, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 10, height: 30, backgroundColor: "#0B1220" }} />
                        <View style={{ width: 30, height: 30, backgroundColor: "#0B1220" }} />
                      </View>
                    </View>
                  </View>
                  <Text style={styles.qrTokenText}>{childQrCode.token.substring(0, 18)}...</Text>
                  <View style={styles.qrDatePill}>
                    <Text style={styles.qrDatePillText}>Válido: {todayDate}</Text>
                  </View>
                </View>
              </View>
            ) : (
              <View style={{ paddingVertical: 40, alignItems: "center" }}>
                <ActivityIndicator size="small" color="#3B82F6" />
                <Text style={{ color: "#9CA3AF", fontSize: 12, marginTop: 8 }}>Generando pase seguro...</Text>
              </View>
            )}
          </View>

          {/* Child informational details card */}
          {activeStudentTrip && (
            <View style={styles.tripDetailsCard}>
              <Text style={styles.detailsSectionTitle}>📋 DETALLES DE TU VIAJE</Text>
              <View style={styles.detailsRow}>
                <Text style={styles.detailsLabel}>Ruta Escolar:</Text>
                <Text style={styles.detailsValue}>{activeStudentTrip.routeName}</Text>
              </View>
              <View style={styles.detailsRow}>
                <Text style={styles.detailsLabel}>Sentido:</Text>
                <Text style={styles.detailsValue}>
                  {activeStudentTrip.direction === "morning_school" ? "☀️ Al Colegio" : "🌙 A Casa"}
                </Text>
              </View>
              <View style={styles.detailsRow}>
                <Text style={styles.detailsLabel}>Estado:</Text>
                <Text style={[styles.detailsValue, { color: statusColor, fontWeight: "bold" }]}>
                  {tripStatus.toUpperCase()}
                </Text>
              </View>
            </View>
          )}

        </ScrollView>
      </SafeAreaView>
    );
  }

  // ----------------- RENDER PARENT SUITE -----------------
  return (
    <SafeAreaView style={styles.parentContainer}>
      {/* Header Toolbar */}
      <View style={styles.mobileHeader}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View style={styles.headerAvatarParent}>
            <Text style={{ color: "white", fontWeight: "bold" }}>👨‍👩‍👦</Text>
          </View>
          <View style={{ marginLeft: 10 }}>
            <Text style={styles.headerTitle}>{me?.fullName}</Text>
            <Text style={styles.headerSubtitle}>Tutor Legal Trakido</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutBtnText}>Salir</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 15 }}>
        
        {/* Child Selector dropdown */}
        <View style={styles.dropdownBox}>
          <Text style={styles.dropdownLabel}>Selecciona tu hijo:</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 5 }}>
            {parentStudents?.map((child) => (
              <TouchableOpacity
                key={child._id}
                style={[styles.childPill, selectedChildId === child._id && styles.childPillActive]}
                onPress={() => setSelectedChildId(child._id)}
              >
                <Text style={[styles.childPillText, selectedChildId === child._id && styles.childPillTextActive]}>
                  👤 {child.fullName}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Real-time Map GPS Simulation Tracker */}
        <View style={styles.mapCard}>
          <Text style={styles.mapHeader}>🚌 MONITOREO DE BUS EN TIEMPO REAL</Text>
          
          {parentResolvedLocation && parentResolvedLocation.status === "in_route" && (
            <View style={styles.resolvedSourceContainer}>
              <Text style={styles.resolvedSourceLabel}>📡 SEÑAL RESUELTA:</Text>
              {parentResolvedLocation.sourceResolved === "child" && (
                <View style={[styles.resolvedBadge, { backgroundColor: "rgba(34, 197, 94, 0.15)", borderColor: "#22C55E" }]}>
                  <Text style={{ color: "#22C55E", fontSize: 10, fontWeight: "bold" }}>📡 Ubicación GPS del Celular de tu Hijo (Prioridad 1)</Text>
                </View>
              )}
              {parentResolvedLocation.sourceResolved === "driver" && (
                <View style={[styles.resolvedBadge, { backgroundColor: "rgba(59, 130, 246, 0.15)", borderColor: "#3B82F6" }]}>
                  <Text style={{ color: "#3B82F6", fontSize: 10, fontWeight: "bold" }}>🚌 Ubicación GPS del Autobús Escolar (Chofer)</Text>
                </View>
              )}
              {parentResolvedLocation.sourceResolved === "vehicle" && (
                <View style={[styles.resolvedBadge, { backgroundColor: "rgba(6, 182, 212, 0.15)", borderColor: "#06B6D4" }]}>
                  <Text style={{ color: "#06B6D4", fontSize: 10, fontWeight: "bold" }}>🏫 Ubicación GPS del Vehículo (Dispositivo IoT)</Text>
                </View>
              )}
              {parentResolvedLocation.sourceResolved === "stale" && (
                <View style={[styles.resolvedBadge, { backgroundColor: "rgba(250, 204, 21, 0.15)", borderColor: "#FACC15" }]}>
                  <Text style={{ color: "#FACC15", fontSize: 10, fontWeight: "bold" }}>⚠️ Última ubicación registrada (Señal débil)</Text>
                </View>
              )}
            </View>
          )}

          {/* Active Operational & Predictive Alerts Visual Overlay (Phase 11) */}
          {parentActiveAlert && (
            <View style={[
              styles.parentAlertBanner,
              { 
                borderColor: parentActiveAlert.severity === "critical" ? "#EF4444" : "#FACC15",
                backgroundColor: parentActiveAlert.severity === "critical" ? "rgba(239, 68, 68, 0.15)" : "rgba(250, 204, 21, 0.15)"
              }
            ]}>
              <Text style={[
                styles.parentAlertTitle,
                { color: parentActiveAlert.severity === "critical" ? "#EF4444" : "#FACC15" }
              ]}>
                {parentActiveAlert.severity === "critical" ? "🚨 ALERTA CRÍTICA DE SEGURIDAD" : "⚠️ INCIDENCIA EN LA RUTA"}
              </Text>
              <Text style={styles.parentAlertDesc}>
                {parentActiveAlert.alertType === "CHILD_AWAY_FROM_BUS" && "Tu hijo está abordado pero su celular se detecta separado del bus escolar a más de 250m."}
                {parentActiveAlert.alertType === "BUS_ROUTE_DEVIATION" && "¡Desviación de ruta! El autobús se ha alejado críticamente de su recorrido planeado."}
                {parentActiveAlert.alertType === "BUS_DELAYED" && "El autobús presenta un retraso operativo significativo (> 10 mins)."}
                {parentActiveAlert.alertType === "INVALID_QR_ATTEMPT" && "Se detectó un intento fallido de escaneo con credencial incorrecta."}
                {!["CHILD_AWAY_FROM_BUS", "BUS_ROUTE_DEVIATION", "BUS_DELAYED", "INVALID_QR_ATTEMPT"].includes(parentActiveAlert.alertType) && "Incidencia reportada en tránsito."}
              </Text>
            </View>
          )}

          {/* Coordinate Projection and Mapping */}
          {(() => {
            const projectCoords = (lat: number, lng: number) => {
              const minLat = 18.4650;
              const maxLat = 18.4900;
              const minLng = -69.9450;
              const maxLng = -69.9250;

              const topPercent = 100 - ((lat - minLat) / (maxLat - minLat)) * 100;
              const leftPercent = ((lng - minLng) / (maxLng - minLng)) * 100;

              return {
                top: Math.max(0, Math.min(80, topPercent)) + "%",
                left: Math.max(0, Math.min(85, leftPercent)) + "%",
              };
            };

            const stopsList = [
              { name: "🏠 Casa", lat: 18.4861, lng: -69.9312 },
              { name: "Churchill", lat: 18.4754, lng: -69.9405 },
              { name: "Lincoln", lat: 18.4682, lng: -69.9348 },
              { name: "🏫 Colegio", lat: 18.4735, lng: -69.9295 },
            ];

            const activeLat = (parentResolvedLocation && parentResolvedLocation.status === "in_route")
              ? parentResolvedLocation.latitude
              : busLatitude;
            const activeLng = (parentResolvedLocation && parentResolvedLocation.status === "in_route")
              ? parentResolvedLocation.longitude
              : busLongitude;

            const busPos = projectCoords(activeLat, activeLng);

            return (
              <View style={styles.simulatedMapGraphics}>
                {/* SVG/Absolute connecting line routes path / visual trail */}
                <View style={styles.routePathLine} />

                {/* Stops landmarks */}
                {stopsList.map((stop, i) => {
                  const pos = projectCoords(stop.lat, stop.lng);
                  return (
                    <View key={i} style={[styles.mapStopLandmark, { left: pos.left as any, top: pos.top as any }]}>
                      <Text style={{ fontSize: 9, color: "#94A3B8", fontWeight: "bold" }}>
                        {stop.name}
                      </Text>
                    </View>
                  );
                })}

                {/* School Bus dynamic marker moving inside intervals */}
                <View style={[styles.busMarker, { left: busPos.left as any, top: busPos.top as any }]}>
                  <Text style={{ fontSize: 24 }}>🚌</Text>
                  {parentResolvedLocation?.sourceResolved === "child" && (
                    <View style={styles.miniChildMarker}>
                      <Text style={{ fontSize: 9 }}>👶</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })()}

          {(() => {
            const activeLat = (parentResolvedLocation && parentResolvedLocation.status === "in_route")
              ? parentResolvedLocation.latitude
              : busLatitude;
            const activeLng = (parentResolvedLocation && parentResolvedLocation.status === "in_route")
              ? parentResolvedLocation.longitude
              : busLongitude;

            const sourceText = parentResolvedLocation?.status === "in_route"
              ? parentResolvedLocation.sourceResolved.toUpperCase()
              : "SIMULADO";

            return (
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12, paddingHorizontal: 5 }}>
                <View style={{ flex: 1.5 }}>
                  <Text style={{ color: "#9CA3AF", fontSize: 11 }}>COORDENADAS GPS ({sourceText})</Text>
                  <Text style={{ color: "white", fontSize: 12, fontWeight: "bold" }}>
                    {activeLat.toFixed(5)}°, {activeLng.toFixed(5)}°
                  </Text>
                </View>
                <View style={{ flex: 1, alignItems: "flex-end" }}>
                  <Text style={{ color: "#9CA3AF", fontSize: 11 }}>ETA ESTIMADO</Text>
                  <Text style={{ color: "#22C55E", fontSize: 13, fontWeight: "bold" }}>
                    {parentResolvedLocation?.status === "in_route" ? Math.max(1, Math.round(parentResolvedLocation.accuracyMeters * 1.5)) : simulatedEta} Minutos
                  </Text>
                </View>
              </View>
            );
          })()}
        </View>

        {/* Notificar Ausencia Center */}
        <View style={styles.absenceBox}>
          <Text style={styles.absenceHeader}>📅 JUSTIFICAR AUSENCIA HOY</Text>
          <Text style={styles.absenceText}>
            Si tu hijo no tomará el transporte escolar hoy, notifica preventivamente al chofer:
          </Text>

          <View style={[styles.inputGroup, { marginTop: 10 }]}>
            <Text style={styles.inputLabel}>Motivo Justificación</Text>
            <TextInput
              style={[styles.input, { height: 40 }]}
              value={absenceReason}
              onChangeText={setAbsenceReason}
              placeholder="Ej. Fiebre, Cita dental, Viaje..."
              placeholderTextColor="#4B5563"
            />
          </View>

          <TouchableOpacity style={styles.reportAbsenceBtn} onPress={handleReportAbsenceSubmit}>
            <Text style={styles.reportAbsenceText}>Enviar Reporte de Ausencia</Text>
          </TouchableOpacity>

          {absenceReported && (
            <View style={styles.successBadge}>
              <Text style={styles.successText}>✓ ¡Ausencia guardada y sincronizada!</Text>
            </View>
          )}
        </View>

        {/* Financial statement Invoices list */}
        <View style={styles.invoicesBox}>
          <Text style={styles.invoicesHeader}>💳 ESTADO DE CUENTA / MENSUALIDAD</Text>
          
          {parentInvoices && parentInvoices.length > 0 ? (
            parentInvoices.map((inv) => (
              <View key={inv._id} style={styles.invoiceRow}>
                <View>
                  <Text style={styles.invoiceDesc}>{inv.description}</Text>
                  <Text style={styles.invoiceDueDate}>Vence: {new Date(inv.dueDate).toLocaleDateString()}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.invoiceAmount}>{inv.amount.toLocaleString()} {inv.currency || "DOP"}</Text>
                  <Text style={[styles.invoiceStatus, { color: inv.status === "pending" ? "#FACC15" : "#22C55E" }]}>
                    {inv.status === "pending" 
                      ? "Pendiente" 
                      : inv.status === "paid_online" 
                        ? "Pagada Online" 
                        : inv.status === "paid_cash" 
                          ? "Pagada Efectivo" 
                          : "Pagada"}
                  </Text>
                  {inv.status === "pending" && (
                    <TouchableOpacity
                      style={styles.payNowBtn}
                      onPress={() => handleInitiatePayment(inv)}
                    >
                      <Text style={styles.payNowText}>💳 Pagar Online</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))
          ) : (
            <Text style={{ color: "#9CA3AF", textAlign: "center", fontStyle: "italic", marginTop: 10 }}>No hay facturas registradas.</Text>
          )}
        </View>

      </ScrollView>

      {/* Payment Sheet Overlay for Parent Invoices */}
      {paymentStep !== "idle" && paymentInvoice && (
        <View style={styles.sheetOverlay}>
          <View style={styles.sheetContent}>
            <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Pago Seguro de Factura</Text>
                <Text style={{ color: "#9CA3AF", fontSize: 12, marginTop: 2 }}>
                  {paymentInvoice.description}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPaymentStep("idle")}>
                <Text style={styles.closeSheetBtn}>✕</Text>
              </TouchableOpacity>
            </View>

            {paymentStep === "form" && (
              <View>
                {/* Credit Card Graphic Preview (Visual Wow factor!) */}
                <View style={styles.creditCardGraphic}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={styles.ccBrand}>Trakido Pay</Text>
                    <Text style={{ fontSize: 24, color: "white" }}>💳</Text>
                  </View>
                  <Text style={styles.ccNumber}>
                    {cardNumber || "•••• •••• •••• ••••"}
                  </Text>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 15 }}>
                    <View style={{ flex: 2 }}>
                      <Text style={styles.ccLabel}>TITULAR</Text>
                      <Text style={styles.ccValue} numberOfLines={1}>
                        {(cardName || "NOMBRE DEL TITULAR").toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1, alignItems: "flex-end" }}>
                      <Text style={styles.ccLabel}>VENCE</Text>
                      <Text style={styles.ccValue}>{cardExpiry || "MM/AA"}</Text>
                    </View>
                  </View>
                </View>

                {paymentError ? (
                  <View style={[styles.errorBadge, { marginBottom: 12 }]}>
                    <Text style={styles.errorText}>⚠️ {paymentError}</Text>
                  </View>
                ) : null}

                {/* Form Fields */}
                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Nombre en la Tarjeta</Text>
                  <TextInput
                    style={[styles.input, { height: 40 }]}
                    placeholder="Ej. Juan Pérez"
                    placeholderTextColor="#4B5563"
                    value={cardName}
                    onChangeText={setCardName}
                  />
                </View>

                <View style={styles.inputGroup}>
                  <Text style={styles.inputLabel}>Número de Tarjeta</Text>
                  <TextInput
                    style={[styles.input, { height: 40 }]}
                    placeholder="4111 2222 3333 4444"
                    placeholderTextColor="#4B5563"
                    keyboardType="numeric"
                    value={cardNumber}
                    onChangeText={handleCardNumberChange}
                  />
                </View>

                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={[styles.inputGroup, { flex: 1 }]}>
                    <Text style={styles.inputLabel}>Expiración</Text>
                    <TextInput
                      style={[styles.input, { height: 40 }]}
                      placeholder="MM/AA"
                      placeholderTextColor="#4B5563"
                      keyboardType="numeric"
                      value={cardExpiry}
                      onChangeText={handleCardExpiryChange}
                    />
                  </View>
                  <View style={[styles.inputGroup, { flex: 1 }]}>
                    <Text style={styles.inputLabel}>CVV</Text>
                    <TextInput
                      style={[styles.input, { height: 40 }]}
                      placeholder="123"
                      placeholderTextColor="#4B5563"
                      keyboardType="numeric"
                      secureTextEntry
                      value={cardCvv}
                      onChangeText={handleCardCvvChange}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.confirmPayBtn}
                  onPress={handleConfirmPaymentSubmit}
                >
                  <Text style={styles.confirmPayText}>
                    Confirmar Pago • {paymentInvoice.amount.toLocaleString()} DOP
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {paymentStep === "processing" && (
              <View style={{ paddingVertical: 30, alignItems: "center" }}>
                <ActivityIndicator size="large" color="#3B82F6" />
                <Text style={styles.processingTitle}>Procesando Pago Seguro</Text>
                <Text style={styles.processingSubtitle}>{paymentProgressText}</Text>
                <Text style={{ color: "#4B5563", fontSize: 11, marginTop: 15 }}>
                  Por favor no cierres la aplicación
                </Text>
              </View>
            )}

            {paymentStep === "success" && (
              <View style={{ paddingVertical: 25, alignItems: "center" }}>
                <View style={styles.successIconCircle}>
                  <Text style={{ fontSize: 32, color: "#22C55E", fontWeight: "bold" }}>✓</Text>
                </View>
                <Text style={styles.successTitle}>¡Pago Exitoso!</Text>
                <Text style={styles.successSubtitle}>
                  La mensualidad ha sido acreditada correctamente. Hemos enviado un recibo a tu correo.
                </Text>
                <TouchableOpacity
                  style={styles.closeSuccessBtn}
                  onPress={() => setPaymentStep("idle")}
                >
                  <Text style={styles.closeSuccessText}>Volver a Facturas</Text>
                </TouchableOpacity>
              </View>
            )}

            {paymentStep === "error" && (
              <View style={{ paddingVertical: 25, alignItems: "center" }}>
                <View style={styles.errorIconCircle}>
                  <Text style={{ fontSize: 32, color: "#EF4444", fontWeight: "bold" }}>✕</Text>
                </View>
                <Text style={styles.errorTitle}>Error en el Pago</Text>
                <Text style={styles.errorSubtitle}>{paymentError}</Text>
                <TouchableOpacity
                  style={styles.retryBtn}
                  onPress={() => setPaymentStep("form")}
                >
                  <Text style={styles.retryBtnText}>Reintentar Pago</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  centeredContainer: {
    flex: 1,
    backgroundColor: "#0B1220",
    justifyContent: "center",
    alignItems: "center"
  },
  
  // Login Styles
  loginContainer: {
    flex: 1,
    backgroundColor: "#0B1220",
  },
  logoCircle: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: "#2563EB",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5
  },
  logoLetter: {
    color: "white",
    fontSize: 32,
    fontWeight: "bold"
  },
  loginTitle: {
    fontSize: 26,
    color: "white",
    fontWeight: "bold",
    marginBottom: 4
  },
  loginSubtitle: {
    fontSize: 14,
    color: "#9CA3AF",
    fontStyle: "italic",
    marginBottom: 20
  },
  helperBox: {
    backgroundColor: "#1E293B",
    borderColor: "#334155",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    width: "100%",
    marginBottom: 20
  },
  helperHeader: {
    color: "#E2E8F0",
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 8
  },
  helperRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5
  },
  helperEmoji: {
    fontSize: 16,
    marginRight: 8
  },
  helperText: {
    color: "#94A3B8",
    fontSize: 13
  },
  inputGroup: {
    width: "100%",
    marginBottom: 15
  },
  inputLabel: {
    color: "#E5E7EB",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 6
  },
  input: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 10,
    color: "white",
    paddingHorizontal: 15,
    height: 48,
    fontSize: 15
  },
  loginButton: {
    backgroundColor: "#2563EB",
    borderRadius: 10,
    height: 48,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 15,
    elevation: 3
  },
  loginButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold"
  },
  errorBadge: {
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderColor: "rgba(239, 68, 68, 0.3)",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    width: "100%",
    marginBottom: 15
  },
  errorText: {
    color: "#EF4444",
    fontSize: 13,
    textAlign: "center"
  },
  successBadge: {
    backgroundColor: "rgba(34, 197, 94, 0.15)",
    borderColor: "rgba(34, 197, 94, 0.3)",
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    marginTop: 10,
    width: "100%"
  },
  successText: {
    color: "#22C55E",
    fontSize: 13,
    textAlign: "center",
    fontWeight: "600"
  },

  // Header Toolbar
  mobileHeader: {
    height: 65,
    backgroundColor: "#0E172B",
    borderBottomWidth: 1,
    borderBottomColor: "#1F2937",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 15
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#2563EB",
    justifyContent: "center",
    alignItems: "center"
  },
  headerAvatarParent: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#22C55E",
    justifyContent: "center",
    alignItems: "center"
  },
  headerTitle: {
    color: "white",
    fontSize: 15,
    fontWeight: "bold"
  },
  headerSubtitle: {
    color: "#9CA3AF",
    fontSize: 11
  },
  logoutBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#EF444450"
  },
  logoutBtnText: {
    color: "#EF4444",
    fontSize: 12,
    fontWeight: "600"
  },

  // Driver Suite Styles
  driverContainer: {
    flex: 1,
    backgroundColor: "#0B1220"
  },
  tripEmptyCard: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    alignItems: "center"
  },
  emptyHeader: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
    textAlign: "center"
  },
  emptyText: {
    color: "#9CA3AF",
    fontSize: 13,
    textAlign: "center",
    marginTop: 5
  },
  actionBtn: {
    height: 40,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center"
  },
  actionBtnText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 13
  },
  tripActiveCard: {
    backgroundColor: "#0E172B",
    borderColor: "#2563EB50",
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    marginBottom: 15
  },
  activeTripLabel: {
    color: "#3B82F6",
    fontSize: 10,
    fontWeight: "bold"
  },
  activeTripName: {
    color: "white",
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 4
  },
  activeTripDetails: {
    color: "#9CA3AF",
    fontSize: 12,
    marginTop: 2
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 99
  },
  startTripBtn: {
    backgroundColor: "#2563EB",
    borderRadius: 10,
    height: 42,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 15
  },
  startTripText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 14
  },
  endTripBtn: {
    backgroundColor: "#EF4444",
    borderRadius: 10,
    height: 42,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 15
  },
  endTripText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 14
  },

  // QR Simulator Panel
  qrSimulatorBox: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginTop: 5
  },
  qrSimulatorHeader: {
    color: "#FACC15",
    fontSize: 12,
    fontWeight: "bold"
  },
  qrSimulatorText: {
    color: "#9CA3AF",
    fontSize: 11,
    marginTop: 4
  },
  qrStudentPill: {
    backgroundColor: "#1F2937",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginRight: 8
  },
  qrPillText: {
    color: "white",
    fontSize: 12,
    fontWeight: "600"
  },
  scannerResult: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginTop: 12
  },

  // Boarding manifest styles
  manifestTitle: {
    color: "white",
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: 10
  },
  studentManifestRow: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8
  },
  studentAvatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#3B82F6",
    justifyContent: "center",
    alignItems: "center"
  },
  studentManifestName: {
    color: "white",
    fontSize: 14,
    fontWeight: "600"
  },
  studentManifestStop: {
    color: "#9CA3AF",
    fontSize: 11,
    marginTop: 2
  },
  badge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 12
  },
  emptyManifest: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 12,
    padding: 20
  },

  // Action sheet details
  sheetOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
    zIndex: 1000
  },
  sheetContent: {
    backgroundColor: "#0E172B",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    borderColor: "#1F2937",
    borderTopWidth: 1
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 15
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "white"
  },
  closeSheetBtn: {
    fontSize: 20,
    color: "#9CA3AF"
  },
  sheetLabel: {
    color: "#9CA3AF",
    fontSize: 11,
    marginTop: 10
  },
  sheetValue: {
    color: "white",
    fontSize: 14,
    marginTop: 2,
    marginBottom: 5
  },
  sheetActionsContainer: {
    flexDirection: "column",
    gap: 10,
    marginTop: 20
  },
  sheetActionBtn: {
    height: 42,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center"
  },
  sheetActionBtnText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 14
  },

  // Parent Suite Styles
  parentContainer: {
    flex: 1,
    backgroundColor: "#0B1220"
  },
  dropdownBox: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 15
  },
  dropdownLabel: {
    color: "#9CA3AF",
    fontSize: 12,
    fontWeight: "bold"
  },
  childPill: {
    backgroundColor: "#1F2937",
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 8,
    borderWidth: 1,
    borderColor: "transparent"
  },
  childPillActive: {
    backgroundColor: "rgba(34, 197, 94, 0.15)",
    borderColor: "#22C55E"
  },
  childPillText: {
    color: "#9CA3AF",
    fontSize: 12,
    fontWeight: "600"
  },
  childPillTextActive: {
    color: "#22C55E"
  },

  // Parent Map Tracker
  mapCard: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 15
  },
  mapHeader: {
    color: "#3B82F6",
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 8
  },
  simulatedMapGraphics: {
    height: 180,
    backgroundColor: "#0B1220",
    borderRadius: 12,
    position: "relative",
    borderColor: "#1F2937",
    borderWidth: 1,
    overflow: "hidden"
  },
  mapStopLandmark: {
    position: "absolute",
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 4
  },
  busMarker: {
    position: "absolute",
    zIndex: 10,
    justifyContent: "center",
    alignItems: "center"
  },

  // Absence section
  absenceBox: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 15
  },
  absenceHeader: {
    color: "#FACC15",
    fontSize: 12,
    fontWeight: "bold"
  },
  absenceText: {
    color: "#9CA3AF",
    fontSize: 11,
    marginTop: 4
  },
  reportAbsenceBtn: {
    backgroundColor: "#FACC15",
    borderRadius: 10,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 15
  },
  reportAbsenceText: {
    color: "#0B1220",
    fontWeight: "bold",
    fontSize: 14
  },

  // Invoices section
  invoicesBox: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 15
  },
  invoicesHeader: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
    marginBottom: 5
  },
  invoiceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#1F2937",
    paddingVertical: 10
  },
  invoiceDesc: {
    color: "white",
    fontSize: 13,
    fontWeight: "600"
  },
  invoiceDueDate: {
    color: "#9CA3AF",
    fontSize: 11,
    marginTop: 2
  },
  invoiceAmount: {
    color: "white",
    fontSize: 14,
    fontWeight: "700"
  },
  invoiceStatus: {
    fontSize: 11,
    fontWeight: "bold",
    marginTop: 2
  },
  payNowBtn: {
    backgroundColor: "rgba(37, 99, 235, 0.15)",
    borderColor: "#2563EB",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    marginTop: 6,
  },
  payNowText: {
    color: "#3B82F6",
    fontSize: 12,
    fontWeight: "bold"
  },
  creditCardGraphic: {
    backgroundColor: "#1E3A8A",
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#3B82F650",
  },
  ccBrand: {
    color: "white",
    fontSize: 14,
    fontWeight: "bold",
    letterSpacing: 1,
  },
  ccNumber: {
    color: "white",
    fontSize: 18,
    fontWeight: "bold",
    textAlign: "center",
    marginVertical: 12,
    letterSpacing: 2,
  },
  ccLabel: {
    color: "#93C5FD",
    fontSize: 9,
    fontWeight: "600",
  },
  ccValue: {
    color: "white",
    fontSize: 12,
    fontWeight: "bold",
    marginTop: 2,
  },
  confirmPayBtn: {
    backgroundColor: "#2563EB",
    borderRadius: 10,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 15,
  },
  confirmPayText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 15,
  },
  processingTitle: {
    color: "white",
    fontSize: 18,
    fontWeight: "bold",
    marginTop: 15,
  },
  processingSubtitle: {
    color: "#9CA3AF",
    fontSize: 13,
    marginTop: 5,
    textAlign: "center",
  },
  successIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(34, 197, 94, 0.15)",
    borderColor: "#22C55E",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
  },
  successTitle: {
    color: "white",
    fontSize: 20,
    fontWeight: "bold",
  },
  successSubtitle: {
    color: "#9CA3AF",
    fontSize: 13,
    marginTop: 8,
    textAlign: "center",
    paddingHorizontal: 10,
  },
  closeSuccessBtn: {
    backgroundColor: "#22C55E",
    borderRadius: 10,
    height: 40,
    paddingHorizontal: 20,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
  },
  closeSuccessText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 14,
  },
  errorIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    borderColor: "#EF4444",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
  },
  errorTitle: {
    color: "white",
    fontSize: 20,
    fontWeight: "bold",
  },
  errorSubtitle: {
    color: "#9CA3AF",
    fontSize: 13,
    marginTop: 8,
    textAlign: "center",
    paddingHorizontal: 10,
  },
  retryBtn: {
    backgroundColor: "#EF4444",
    borderRadius: 10,
    height: 40,
    paddingHorizontal: 20,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
  },
  retryBtnText: {
    color: "white",
    fontWeight: "bold",
    fontSize: 14,
  },
  driverSubtabBox: {
    flexDirection: "row",
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 12,
    padding: 4,
    marginHorizontal: 15,
    marginTop: 15,
  },
  driverSubtabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  driverSubtabBtnActive: {
    backgroundColor: "#1F2937",
  },
  driverSubtabText: {
    color: "#9CA3AF",
    fontSize: 13,
    fontWeight: "600",
  },
  driverSubtabTextActive: {
    color: "white",
  },
  earningsGrid: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 15,
  },
  earningsCard: {
    flex: 1,
    backgroundColor: "#0E172B",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  earningsCardLabel: {
    color: "#9CA3AF",
    fontSize: 10,
    fontWeight: "bold",
  },
  earningsCardValue: {
    fontSize: 16,
    fontWeight: "bold",
    marginVertical: 4,
  },
  earningsCardMuted: {
    color: "#4B5563",
    fontSize: 9,
  },
  totalEarningsBanner: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 14,
    padding: 15,
    alignItems: "center",
    marginBottom: 15,
  },
  ticketRow: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  ticketDesc: {
    color: "white",
    fontSize: 13,
    fontWeight: "600",
  },
  ticketMeta: {
    color: "#9CA3AF",
    fontSize: 11,
    marginTop: 2,
  },
  ticketAmount: {
    color: "#22C55E",
    fontSize: 14,
    fontWeight: "bold",
  },
  ticketStatus: {
    fontSize: 11,
    fontWeight: "bold",
    marginTop: 2,
  },
  
  // Child Portal Premium Custom Styles
  childContainer: {
    flex: 1,
    backgroundColor: "#0B1220",
  },
  headerAvatarChild: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#EC4899", // kid-friendly premium warm color
    justifyContent: "center",
    alignItems: "center",
  },
  childStatusCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    alignItems: "center",
    marginBottom: 20,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  childEmojiCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
  },
  childStatusTitle: {
    fontSize: 20,
    fontWeight: "bold",
    textAlign: "center",
  },
  childStatusDesc: {
    color: "#E5E7EB",
    fontSize: 13,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 18,
    paddingHorizontal: 10,
  },
  animationTrack: {
    width: "100%",
    height: 30,
    backgroundColor: "rgba(0,0,0,0.3)",
    borderRadius: 15,
    marginTop: 18,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  animationPulse: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  animationBusProgress: {
    height: "100%",
    justifyContent: "center",
    alignItems: "flex-end",
  },
  gpsSignalBadge: {
    position: "absolute",
    right: 12,
    backgroundColor: "rgba(34, 197, 94, 0.2)",
    borderColor: "#22C55E",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 1,
    paddingHorizontal: 6,
  },
  gpsSignalBadgeText: {
    color: "#22C55E",
    fontSize: 9,
    fontWeight: "bold",
  },
  confettiBanner: {
    marginTop: 15,
    backgroundColor: "rgba(16, 185, 129, 0.2)",
    borderColor: "#10B981",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 5,
    paddingHorizontal: 15,
  },
  confettiText: {
    color: "#10B981",
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  qrPassBox: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    alignItems: "center",
  },
  qrPassTitle: {
    color: "white",
    fontSize: 14,
    fontWeight: "bold",
  },
  qrPassSubtitle: {
    color: "#9CA3AF",
    fontSize: 11,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 18,
  },
  qrContainer: {
    width: "100%",
    alignItems: "center",
  },
  qrBadgeFrame: {
    backgroundColor: "#1E293B",
    borderColor: "#334155",
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    width: "85%",
  },
  qrHeaderTag: {
    color: "#E2E8F0",
    fontSize: 11,
    fontWeight: "bold",
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  qrBarcodeGraphic: {
    padding: 10,
    backgroundColor: "white",
    borderRadius: 10,
    elevation: 3,
  },
  qrTokenText: {
    color: "#94A3B8",
    fontSize: 10,
    marginTop: 10,
    fontFamily: "monospace",
  },
  qrDatePill: {
    backgroundColor: "rgba(37, 99, 235, 0.15)",
    borderColor: "#3B82F6",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 2,
    paddingHorizontal: 8,
    marginTop: 8,
  },
  qrDatePillText: {
    color: "#3B82F6",
    fontSize: 9,
    fontWeight: "bold",
  },
  tripDetailsCard: {
    backgroundColor: "#0E172B",
    borderColor: "#1F2937",
    borderWidth: 1,
    borderRadius: 20,
    padding: 20,
    marginBottom: 10,
  },
  detailsSectionTitle: {
    color: "white",
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 12,
  },
  detailsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.03)",
  },
  detailsLabel: {
    color: "#9CA3AF",
    fontSize: 12,
  },
  detailsValue: {
    color: "white",
    fontSize: 12,
    fontWeight: "600",
  },
  
  // Resolved GPS UI Components for Parent Map
  resolvedSourceContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  resolvedSourceLabel: {
    color: "#9CA3AF",
    fontSize: 10,
    fontWeight: "bold",
  },
  resolvedBadge: {
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  routePathLine: {
    position: "absolute",
    left: "15%",
    right: "15%",
    top: "50%",
    height: 4,
    backgroundColor: "rgba(37, 99, 235, 0.15)",
    zIndex: 1,
  },
  miniChildMarker: {
    position: "absolute",
    right: -6,
    top: -6,
    backgroundColor: "#EC4899",
    width: 14,
    height: 14,
    borderRadius: 7,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "white",
  },
  parentAlertBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    flexDirection: "column",
    gap: 4,
  },
  parentAlertTitle: {
    fontSize: 12,
    fontWeight: "bold",
    letterSpacing: 0.5,
  },
  parentAlertDesc: {
    color: "#E5E7EB",
    fontSize: 11,
    lineHeight: 15,
  }
});
