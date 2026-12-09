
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

const $ = id => document.getElementById(id);

let stopMessages = null;
let stopPairing = null;
let pairingTimer = null;

let audioContext = null;
let audioEnabled = false;
let deferredInstall = null;

let alertsEnabled =
    localStorage.getItem("alertsEnabled") === "true";

let seenMessages = new Set();

let swRegistration = null;


async function registerWorker() {
    if (!("serviceWorker" in navigator)) return;

    try {
        swRegistration =
            await navigator.serviceWorker.register("./sw.js");

        swRegistration =
            await navigator.serviceWorker.ready;

    } catch {
        $("notification-status").textContent =
            "Service worker unavailable.";
    }
}

registerWorker();


/* NAVIGATION */

document.querySelectorAll(".nav-button").forEach(button => {
    button.addEventListener("click", () => {

        document.querySelectorAll(".page").forEach(page => {
            page.classList.remove("active");
        });

        document.querySelectorAll(".nav-button").forEach(btn => {
            btn.classList.remove("selected");
        });

        $(button.dataset.page).classList.add("active");
        button.classList.add("selected");
    });
});


/* SETTINGS */

["sound", "vibration", "preview"].forEach(name => {

    const element = $(`${name}-toggle`);
    const saved = localStorage.getItem(name);

    if (saved !== null) {
        element.checked = saved === "true";
    }

    element.addEventListener("change", () => {
        localStorage.setItem(name, element.checked);
    });
});


/* AUDIO */

async function unlockAudio() {

    const AudioClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioClass) return false;

    if (!audioContext) {
        audioContext = new AudioClass();
    }

    await audioContext.resume();

    audioEnabled = audioContext.state === "running";

    return audioEnabled;
}


function playAlert() {

    if (!$("sound-toggle").checked) return;

    if (!audioEnabled || !audioContext) return;

    if (audioContext.state !== "running") return;

    const start = audioContext.currentTime;

    [660, 880, 1040].forEach((frequency, index) => {

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = "sine";
        oscillator.frequency.value = frequency;

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        const time = start + index * 0.22;

        gain.gain.setValueAtTime(0.001, time);

        gain.gain.exponentialRampToValueAtTime(
            0.18,
            time + 0.025
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            time + 0.19
        );

        oscillator.start(time);
        oscillator.stop(time + 0.2);
    });
}


/* NOTIFICATIONS */

function updateAlertStatus() {

    $("alert-status").textContent =
        alertsEnabled ? "ON" : "OFF";

    $("alert-status").classList.toggle(
        "online",
        alertsEnabled
    );

    $("enable-alerts").textContent =
        alertsEnabled
            ? "Enable / restore alerts"
            : "Enable notifications";

    if (alertsEnabled && !audioEnabled) {
        $("notification-status").textContent =
            "Tap Enable / restore alerts to activate sound.";
    }
}

updateAlertStatus();


$("enable-alerts").addEventListener("click", async () => {

    try {
        await unlockAudio();
    } catch {
        audioEnabled = false;
    }

    let permission = "unsupported";

    if ("Notification" in window) {
        try {
            permission =
                await Notification.requestPermission();
        } catch {
            permission = Notification.permission;
        }
    }

    alertsEnabled = true;

    localStorage.setItem("alertsEnabled", "true");

    updateAlertStatus();

    $("notification-status").textContent =
        `Sound: ${audioEnabled ? "ready" : "unavailable"}. ` +
        `Notifications: ${permission}.`;

    playAlert();
});


async function notifyMessage(message) {

    if (!alertsEnabled) return;

    playAlert();

    if (
        $("vibration-toggle").checked &&
        "vibrate" in navigator
    ) {
        navigator.vibrate([200, 100, 200]);
    }

    if (
        !("Notification" in window) ||
        Notification.permission !== "granted" ||
        !swRegistration
    ) {
        return;
    }

    const preview = $("preview-toggle").checked;

    try {
        await swRegistration.showNotification(
            "xPilot Companion",
            {
                body: preview
                    ? `${message.sender}: ${message.message}`
                    : "New companion message received.",

                icon: "./icon.svg",
                tag: "xpilot-" + Date.now(),

                silent: !$("sound-toggle").checked,

                data: {
                    url: "./"
                }
            }
        );

    } catch {
        $("notification-status").textContent =
            "Unable to display system notification.";
    }
}


$("test-alert").addEventListener("click", async () => {

    if (!alertsEnabled) {
        $("notification-status").textContent =
            "Enable notifications first.";
        return;
    }

    try {
        await unlockAudio();
    } catch {
        audioEnabled = false;
    }

    await notifyMessage({
        sender: "TEST_ATC",
        message: "Notification system test successful."
    });
});


/* PWA INSTALLATION */

window.addEventListener("beforeinstallprompt", event => {

    event.preventDefault();
    deferredInstall = event;
});


$("install-button").addEventListener("click", async () => {

    if (deferredInstall) {

        await deferredInstall.prompt();

        const choice =
            await deferredInstall.userChoice;

        $("install-status").textContent =
            choice.outcome === "accepted"
                ? "Installation accepted."
                : "Installation cancelled.";

        deferredInstall = null;

    } else {

        $("install-status").textContent =
            "Open Chrome's three-dot menu and select " +
            "Install app or Add to Home screen.";
    }
});


window.addEventListener("appinstalled", () => {
    $("install-status").textContent =
        "Application installed.";
});


/* FIREBASE CONNECTION */

onValue(ref(db, ".info/connected"), snapshot => {

    const connected = snapshot.val() === true;

    $("status").textContent =
        connected ? "● Cloud connected" : "● Cloud disconnected";

    $("status").className =
        connected ? "status online" : "status offline";
});


/* AUTHENTICATION */

onAuthStateChanged(auth, async user => {

    if (!user) {

        try {
            await signInAnonymously(auth);
        } catch {
            $("auth-status").textContent =
                "Authentication failed.";
        }

        return;
    }

    $("device-id").textContent =
        "Device ID: " + user.uid;

    const code = new URLSearchParams(
        location.hash.substring(1)
    ).get("pair");

    try {

        if (code) {
            await pairDevice(user, code);
        } else {

            const owner =
                localStorage.getItem("pairedPC");

            if (owner) {
                watchPairing(owner, user.uid);
            } else {
                $("auth-status").textContent =
                    "No PC paired";
            }
        }

    } catch {
        $("auth-status").textContent =
            "Pairing failed or expired.";
    }
});


/* DEVICE PAIRING */

async function pairDevice(user, code) {

    $("auth-status").textContent =
        "Checking pairing code...";

    if (!/^[A-Za-z0-9_-]{43}$/.test(code)) {
        throw new Error("Invalid pairing code");
    }

    const snapshot = await get(
        ref(db, `pairing/${code}`)
    );

    if (!snapshot.exists()) {
        throw new Error("Expired pairing code");
    }

    const pairing = snapshot.val();

    await set(
        ref(db, `requests/${pairing.owner}/${user.uid}`),
        { code }
    );

    history.replaceState(null, "", location.pathname);

    watchPairing(
        pairing.owner,
        user.uid,
        true,
        pairing.expires
    );
}


function clearMessages() {

    if (stopMessages) {
        stopMessages();
        stopMessages = null;
    }

    seenMessages.clear();

    $("messages").textContent = "No paired PC yet.";
    $("recent-messages").textContent = "No paired PC yet.";
    $("message-count").textContent = "0";
}


function watchPairing(
    owner,
    phoneUid,
    pending = false,
    expires = 0
) {

    if (stopPairing) stopPairing();
    if (pairingTimer) clearTimeout(pairingTimer);

    clearMessages();

    stopPairing = onValue(
        ref(db, `paired/${owner}/${phoneUid}`),

        snapshot => {

            if (snapshot.val() === true) {

                pending = false;

                clearTimeout(pairingTimer);

                localStorage.setItem("pairedPC", owner);

                $("auth-status").textContent =
                    "Device paired successfully";

                $("auth-status").className = "online";

                listenForMessages(owner);

            } else {

                localStorage.removeItem("pairedPC");

                clearMessages();

                $("auth-status").className = "";

                $("auth-status").textContent =
                    pending
                        ? "Waiting for PC approval..."
                        : "No PC paired";
            }
        },

        () => {
            clearMessages();

            $("auth-status").textContent =
                "Unable to verify pairing.";
        }
    );

    if (pending) {

        pairingTimer = setTimeout(() => {

            if (!pending) return;

            pending = false;

            if (stopPairing) {
                stopPairing();
                stopPairing = null;
            }

            $("auth-status").textContent =
                "Pairing expired.";

        }, Math.max(0, expires - Date.now()));
    }
}


/* MESSAGE SYNCHRONISATION */

function listenForMessages(owner) {

    if (stopMessages) stopMessages();

    seenMessages = new Set();

    let initialLoad = true;

    stopMessages = onValue(
        ref(db, `users/${owner}/messages`),

        snapshot => {

            const messages = Object.entries(
                snapshot.val() || {}
            ).sort(([a], [b]) => b.localeCompare(a));

            if (!initialLoad) {

                const incoming = messages
                    .filter(([id]) => !seenMessages.has(id))
                    .reverse();

                // One alert for the newest message in a batch.
                if (incoming.length) {
                    notifyMessage(
                        incoming[incoming.length - 1][1]
                    );
                }
            }

            messages.forEach(([id]) => {
                seenMessages.add(id);
            });

            initialLoad = false;

            $("message-count").textContent =
                messages.length;

            renderMessages($("messages"), messages);

            renderMessages(
                $("recent-messages"),
                messages.slice(0, 4)
            );
        },

        () => {
            clearMessages();

            $("messages").textContent =
                "Message access unavailable.";
        }
    );
}


function renderMessages(container, messages) {

    container.replaceChildren();

    if (!messages.length) {
        container.textContent = "No messages yet.";
        return;
    }

    messages.forEach(([id, message]) => {

        const item = document.createElement("div");
        item.className = "message";

        const sender = document.createElement("strong");
        sender.textContent = message.sender || "Unknown";

        const body = document.createElement("p");
        body.textContent = message.message || "";

        const time = document.createElement("small");

        time.textContent =
            typeof message.timestamp === "number"
                ? new Date(
                    message.timestamp * 1000
                ).toLocaleString()
                : message.timestamp || "";

        item.append(sender, body, time);
        container.appendChild(item);
    });
}
