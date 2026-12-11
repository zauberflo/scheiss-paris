// Firebase-Zugangsdaten für den gemeinsamen Tisch (Online-Sync).
// Diese Werte dürfen öffentlich sein – geschützt wird über die Firestore-Regeln (firestore.rules).
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCoAAEOUh79KzHxEotgqfvplHPiNssRfKY",
  authDomain: "scheiss-paris.firebaseapp.com",
  projectId: "scheiss-paris",
  storageBucket: "scheiss-paris.firebasestorage.app",
  messagingSenderId: "982117264535",
  appId: "1:982117264535:web:9aca75617a4c4c01c28dd2",
  // Realtime Database für die Live-API (Ulanzi). Wenn die Datenbank woanders liegt, URL aus der Firebase-Konsole übernehmen.
  databaseURL: "https://scheiss-paris-default-rtdb.europe-west1.firebasedatabase.app"
};
