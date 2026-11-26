/*
 * TBS — Firebase ayarları
 * Firebase Console → Proje ayarları → Genel → "Uygulamalarınız" → Web uygulaması → firebaseConfig
 * Aşağıdaki null değerini o nesneyle değiştir. Bu değerler gizli anahtar DEĞİLDİR; güvenliği firestore.rules sağlar.
 *
 * Örnek:
 * window.TBS_FIREBASE = {
  apiKey: "AIzaSyCWkAxyRRsOWZqZKu7Lwd0spLBC2GxgtbY",
  authDomain: "turkbis-15ffc.firebaseapp.com",
  projectId: "turkbis-15ffc",
  storageBucket: "turkbis-15ffc.firebasestorage.app",
  messagingSenderId: "835012474338",
  appId: "1:835012474338:web:b9993eefaa0f63f24c75bb"
};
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
