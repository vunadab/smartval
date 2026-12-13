// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
window.SMARTVAL_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCx2Ls_rDRxilTUaf3KWuvmAKG7gB1-kNE",
  authDomain: "smartval-nab.firebaseapp.com",
  databaseURL: "https://smartval-nab-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "smartval-nab",
  storageBucket: "smartval-nab.firebasestorage.app",
  messagingSenderId: "392610589629",
  appId: "1:392610589629:web:76dcdff30869714c4a40d4"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);