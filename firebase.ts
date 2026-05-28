// utils/firebase.ts
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Your Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyCEG1ruHw-NecX-NPqEIAiGeB_ckDSNZv8",
  authDomain: "luminav1-f21ce.firebaseapp.com",
  projectId: "luminav1-f21ce",
  storageBucket: "luminav1-f21ce.appspot.com",
  messagingSenderId: "899492480448",
  appId: "1:899492480448:web:684672bfa8041198fe3425",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Export Firestore
export const firestore = getFirestore(app);
