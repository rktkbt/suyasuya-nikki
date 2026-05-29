import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCR7CCE76AhKOpJJ6xEz5NdQnzAlR6Vho8",
  authDomain: "suyasuya-nikki.firebaseapp.com",
  projectId: "suyasuya-nikki",
  storageBucket: "suyasuya-nikki.firebasestorage.app",
  messagingSenderId: "603464671414",
  appId: "1:603464671414:web:5eba134e5c039d3f698617"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
