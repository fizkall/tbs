/*
 * TBS — Firebase ayarları
 * Firebase Console → Proje ayarları → Genel → "Uygulamalarınız" → Web uygulaması → firebaseConfig
 * Aşağıdaki null değerini o nesneyle değiştir. Bu değerler gizli anahtar DEĞİLDİR; güvenliği firestore.rules sağlar.
 *
 * Örnek:
 * window.TBS_FIREBASE = {
 *   apiKey: "AIza...",
 *   authDomain: "proje-id.firebaseapp.com",
 *   projectId: "proje-id",
 *   storageBucket: "proje-id.firebasestorage.app",
 *   messagingSenderId: "1234567890",
 *   appId: "1:1234567890:web:abc123"
 * };
 */
window.TBS_FIREBASE = {
  apiKey: "AIzaSyC48cYpdVKA1kRjqAo15AbEEZbjNTE_Ug8",
  authDomain: "turkbis-6e962.firebaseapp.com",
  projectId: "turkbis-6e962",
  storageBucket: "turkbis-6e962.firebasestorage.app",
  messagingSenderId: "600031679277",
  appId: "1:600031679277:web:0635c1cea2bce3d84bf9a4",
  measurementId: "G-BQ640TC0PM"
};

/* Başvurular Firestore'a yazılırken aynı anda Google Form'a da gönderilsin mi? (geçiş dönemi yedeği) */
window.TBS_GFORM_MIRROR = true;
