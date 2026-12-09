
import { initializeApp } from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    signInAnonymously,
    onAuthStateChanged
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getDatabase,
    ref,
    get,
    set,
    onValue
} from
"https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";


const firebaseConfig = {
    apiKey: "AIzaSyBAKT7GW5vZs7HEnRw901suAZz5fkG2tfE",
    authDomain: "xpilot-companion.firebaseapp.com",
    databaseURL: "https://xpilot-companion-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "xpilot-companion",
    storageBucket: "xpilot-companion.firebasestorage.app",
    messagingSenderId: "1073721286477",
    appId: "1:1073721286477:web:19cc05309c538f27ad6104"
};


const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

const status = document.getElementById("status");
const authStatus = document.getElementById("auth-status");
const deviceId = document.getElementById("device-id");
const messagesContainer = document.getElementById("messages");

let stopMessages = null;
let stopPairing = null;
let pairingTimer = null;


onValue(ref(db, ".info/connected"), (snapshot) => {
    if (snapshot.val() === true) {
        status.textContent = "Cloud connected";
        status.className = "online";
    } else {
        status.textContent = "Cloud disconnected";
        status.className = "offline";
    }
});


onAuthStateChanged(auth, async (user) => {

    if (!user) {
        try {
            await signInAnonymously(auth);
        } catch (error) {
            authStatus.textContent = error.message;
        }

        return;
    }

    authStatus.textContent = "Authentication successful";
    deviceId.textContent = "Device ID: " + user.uid;

    const code = new URLSearchParams(
        location.hash.substring(1)
    ).get("pair");

    try {

        if (code) {
            await pairDevice(user, code);
        } else {

            const owner = localStorage.getItem("pairedPC");

            if (owner) {
                watchPairing(owner, user.uid);
            } else {
                authStatus.textContent = "No PC paired";
            }
        }

    } catch (error) {
        authStatus.textContent = error.message;
    }
});


async function pairDevice(user, code) {

    authStatus.textContent = "Checking pairing code...";

    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
        throw new Error("Invalid pairing code.");
    }

    const snapshot = await get(
        ref(db, `pairing/${code}`)
    );

    if (!snapshot.exists()) {
        throw new Error("Invalid or expired pairing code.");
    }

    const pairing = snapshot.val();
    const owner = pairing.owner;

    await set(
        ref(db, `requests/${owner}/${user.uid}`),
        { code: code }
    );

    history.replaceState(
        null,
        "",
        location.pathname
    );

    watchPairing(owner, user.uid, true, pairing.expires);
}


function watchPairing(
    owner,
    phoneUid,
    pending = false,
    expires = 0
) {

    if (stopPairing) stopPairing();
    if (stopMessages) stopMessages();
    if (pairingTimer) clearTimeout(pairingTimer);

    let approved = false;

    stopPairing = onValue(
        ref(db, `paired/${owner}/${phoneUid}`),

        (snapshot) => {

            if (snapshot.val() === true) {

                approved = true;
                pending = false;

                if (pairingTimer) {
                    clearTimeout(pairingTimer);
                }

                localStorage.setItem("pairedPC", owner);

                authStatus.textContent =
                    "Device paired successfully!";

                authStatus.className = "online";

                listenForMessages(owner);

            } else {

                localStorage.removeItem("pairedPC");

                if (stopMessages) {
                    stopMessages();
                    stopMessages = null;
                }

                authStatus.className = "";

                if (pending && !approved) {
                    authStatus.textContent =
                        "Waiting for PC approval...";
                } else {
                    authStatus.textContent =
                        "No PC paired";
                }

                messagesContainer.textContent =
                    "No paired PC yet.";
            }
        },

        () => {
            authStatus.textContent =
                "Unable to verify pairing.";
        }
    );

    if (pending) {

        pairingTimer = setTimeout(() => {

            if (!approved) {
                pending = false;

                if (stopPairing) {
                    stopPairing();
                    stopPairing = null;
                }

                authStatus.textContent =
                    "Pairing expired. Generate a new QR code.";
            }

        }, Math.max(0, expires - Date.now()));
    }
}


function listenForMessages(owner) {

    if (stopMessages) stopMessages();

    stopMessages = onValue(
        ref(db, `users/${owner}/messages`),

        (snapshot) => {

            messagesContainer.replaceChildren();

            const messages = snapshot.val() || {};

            Object.entries(messages)
                .sort(([a], [b]) => b.localeCompare(a))
                .forEach(([id, msg]) => {

                    const item =
                        document.createElement("div");

                    item.className = "message";

                    const sender =
                        document.createElement("strong");

                    sender.textContent =
                        msg.sender || "Unknown sender";

                    const body =
                        document.createElement("p");

                    body.textContent =
                        msg.message || "";

                    const timestamp =
                        document.createElement("small");

                    if (typeof msg.timestamp === "number") {
                        timestamp.textContent =
                            new Date(
                                msg.timestamp * 1000
                            ).toLocaleTimeString();
                    } else {
                        timestamp.textContent =
                            msg.timestamp || "";
                    }

                    item.append(sender, body, timestamp);

                    messagesContainer.appendChild(item);
                });

            if (!messagesContainer.children.length) {
                messagesContainer.textContent =
                    "No messages yet.";
            }
        },

        () => {
            messagesContainer.textContent =
                "Message access unavailable.";
        }
    );
}
