
import { db } from "../../js/firebase/firebase-config.js";

import {
    ref,
    get,
    push,
    set,
    update,
    remove,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-database.js";


/* =========================================
   DAKSS DATABASE SERVICE
   ========================================= */


/* =========================================
   GET DATA
   Retrieve data from Firebase
   ========================================= */

export async function getData(path) {

    const dataRef = ref(db, path);
    const snapshot = await get(dataRef);

    if (!snapshot.exists()) {
        return null;
    }

    return snapshot.val();

}


/* =========================================
   ADD DATA
   Create a new record with an automatic ID
   ========================================= */

export async function addData(path, data) {

    const dataRef = ref(db, path);
    const newDataRef = push(dataRef);

    await set(newDataRef, data);

    return newDataRef.key;

}


/* =========================================
   SET DATA
   Create or replace data at a specific path
   ========================================= */

export async function setData(path, data) {

    const dataRef = ref(db, path);

    await set(dataRef, data);

    return {
        success: true,
        path: path
    };

}


/* =========================================
   UPDATE DATA
   Update selected fields
   ========================================= */

export async function updateData(path, data) {

    const dataRef = ref(db, path);

    await update(dataRef, data);

    return {
        success: true,
        path: path
    };

}


/* =========================================
   DELETE DATA
   Delete a record
   ========================================= */

export async function deleteData(path) {

    const dataRef = ref(db, path);

    await remove(dataRef);

    return {
        success: true,
        path: path
    };

}


/* =========================================
   LISTEN TO DATA
   Monitor real-time database changes
   ========================================= */

export function listenToData(path, callback) {

    const dataRef = ref(db, path);

    return onValue(dataRef, (snapshot) => {

        const data = snapshot.exists()
            ? snapshot.val()
            : null;

        callback(data);

    });

}
