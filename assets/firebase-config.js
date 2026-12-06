/*
 * TBS — Firebase ayarları (proje: turkbis-15ffc)
 * Firebase Console → Proje ayarları → Genel → "Uygulamalarınız" → Web uygulaması → firebaseConfig
 * Bu değerler gizli anahtar DEĞİLDİR; güvenliği firestore.rules sağlar.
 */
window.TBS_FIREBASE = {
  apiKey: "AIzaSyCWkAxyRRsOWZqZKu7Lwd0spLBC2GxgtbY",
  authDomain: "turkbis-15ffc.firebaseapp.com",
  projectId: "turkbis-15ffc",
  storageBucket: "turkbis-15ffc.firebasestorage.app",
  messagingSenderId: "835012474338",
  appId: "1:835012474338:web:b9993eefaa0f63f24c75bb"
};

/* App Check — reCAPTCHA v3 site anahtarı (Firebase Console → App Check'te oluşturulunca buraya yazılır) */
window.TBS_APPCHECK_KEY = null;

/* Başvurular Firestore'a yazılırken aynı anda Google Form'a da gönderilsin mi? (geçiş dönemi yedeği) */
window.TBS_GFORM_MIRROR = true;
