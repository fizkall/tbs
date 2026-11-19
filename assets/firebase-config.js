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
window.TBS_FIREBASE = null;

/* Başvurular Firestore'a yazılırken aynı anda Google Form'a da gönderilsin mi? (geçiş dönemi yedeği) */
window.TBS_GFORM_MIRROR = true;
