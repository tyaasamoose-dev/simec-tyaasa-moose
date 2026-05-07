import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

let servicesPromise = null;

export async function getFirebaseServices() {
  if (servicesPromise) return servicesPromise;

  servicesPromise = fetch("/.netlify/functions/firebase-config", { cache: "no-store" })
    .then(async (response) => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok || !payload.config) {
        const missing = payload.missing?.join(", ") || "variables de Firebase";
        throw new Error(`Falta configurar en Netlify: ${missing}`);
      }
      const app = getApps().length ? getApps()[0] : initializeApp(payload.config);
      return {
        app,
        auth: getAuth(app),
        db: getFirestore(app),
        storage: getStorage(app)
      };
    });

  return servicesPromise;
}
