import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAv6ofKQAR9cpI7vjISbHnOgUd4zXUrsoE",
  authDomain: "adhyayan-17175.firebaseapp.com",
  projectId: "adhyayan-17175",
  storageBucket: "adhyayan-17175.firebasestorage.app",
  messagingSenderId: "393275712996",
  appId: "1:393275712996:web:83e94a4dd7be8c35e413f1"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
