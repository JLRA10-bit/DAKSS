
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

import { getDatabase } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyBfstv1fuaMs5ZE793SjDkhdaIwEejjcXU",
    authDomain: "dakss-dev-member2.firebaseapp.com",
    databaseURL: "https://dakss-dev-member2-default-rtdb.asia-southeast1.firebasedatabase.app/",
    projectId: "dakss-dev-member2",
    storageBucket: "dakss-dev-member2.firebasestorage.app",
    messagingSenderId: "397477822436",
    appId: "1:397477822436:web:17b1bac3995f01aae9d1f1"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getDatabase(app);

export default app;
