
import {
    initializeApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth,
    signInAnonymously,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getDatabase,
    ref,
    get,
    set,
    onValue
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";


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


let enabled =
    localStorage.getItem("alertsEnabled") === "true";

let audio = null;
let worker = null;
let busy = false;
let install = null;

let stopMessages = null;
let stopPairing = null;
let timer = null;


/* MASTER NOTIFICATION SWITCH */

const master = document.createElement("input");

master.type = "checkbox";
master.checked = enabled;

const label = document.createElement("label");

label.className = "setting";

label.append(
    "Enable notifications",
    master
);

$("sound-toggle")
    .closest(".card")
    .insertBefore(
        label,
        $("sound-toggle").closest("label")
    );


/* NOTIFICATION PERMISSIONS */

function permission() {

    return "Notification" in window
        ? Notification.permission
        : "unsupported";
}


function update() {

    const soundReady =
        !$("sound-toggle").checked ||
        audio?.state === "running";

    const ready =
        enabled &&
        soundReady &&
        permission() === "granted" &&
        !!worker;

    $("alert-status").textContent =
        ready
            ? "ON"
            : enabled
                ? "SETUP"
                : "OFF";

    $("alert-status").classList.toggle(
        "online",
        ready
    );

    const button = $("enable-alerts");

    button.hidden = ready;

    button.style.display =
        ready ? "none" : "";

    button.disabled = busy;

    button.textContent =
        permission() === "denied"
            ? "Notifications blocked"
            : enabled
                ? "Restore alerts"
                : "Enable notifications";

    if (
        permission() === "denied" &&
        soundReady
    ) {
        button.disabled = true;
    }

    if (ready) {

        $("notification-status").textContent =
            "Notifications enabled.";

    } else if (!enabled) {

        $("notification-status").textContent =
            "Notifications disabled.";

    } else if (permission() === "denied") {

        $("notification-status").textContent =
            "Allow notifications in Chrome site settings.";

    } else if (!soundReady) {

        $("notification-status").textContent =
            "Tap Restore alerts to activate sound.";

    } else {

        $("notification-status").textContent =
            `Notification permission: ${permission()}.`;
    }

    $("test-alert").disabled = !enabled;

    master.checked = enabled;
}


function save(value) {

    enabled = value;

    localStorage.setItem(
        "alertsEnabled",
        String(value)
    );

    update();
}


/* AUDIO ENGINE */

async function unlock() {

    if (!$("sound-toggle").checked) {
        return;
    }

    const AudioClass =
        window.AudioContext ||
        window.webkitAudioContext;

    if (!AudioClass) {
        return;
    }

    if (!audio) {

        audio = new AudioClass();

        audio.onstatechange = update;
    }

    await audio.resume();
}


async function enable() {

    if (busy) {
        return;
    }

    busy = true;

    save(true);

    try {

        const audioTask =
            unlock().catch(() => {});

        if (permission() === "default") {

            await Notification.requestPermission();
        }

        await audioTask;

    } catch {

        // Permission or audio setup failed.

    } finally {

        busy = false;

        update();
    }
}


$("enable-alerts").onclick = enable;


master.onchange = () => {

    if (master.checked) {

        enable();

    } else {

        save(false);
    }
};


/* NOTIFICATION PREFERENCES */

for (
    const name of [
        "sound",
        "vibration",
        "preview"
    ]
) {

    const element = $(`${name}-toggle`);

    const saved = localStorage.getItem(name);

    if (saved !== null) {

        element.checked = saved === "true";
    }

    element.onchange = () => {

        localStorage.setItem(
            name,
            String(element.checked)
        );

        update();
    };
}


/* ALERT SOUND */

function tone() {

    if (!$("sound-toggle").checked) {
        return;
    }

    if (audio?.state !== "running") {
        return;
    }

    const frequencies = [
        660,
        880,
        1040
    ];

    frequencies.forEach((frequency, index) => {

        const oscillator =
            audio.createOscillator();

        const gain =
            audio.createGain();

        const start =
            audio.currentTime + index * 0.22;

        oscillator.type = "sine";

        oscillator.frequency.value =
            frequency;

        oscillator.connect(gain);

        gain.connect(audio.destination);

        gain.gain.setValueAtTime(
            0.001,
            start
        );

        gain.gain.exponentialRampToValueAtTime(
            0.18,
            start + 0.025
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            start + 0.19
        );

        oscillator.start(start);

        oscillator.stop(start + 0.2);
    });
}


/* DISPLAY NOTIFICATION */

async function notify(message) {

    if (!enabled) {
        return;
    }

    tone();

    if ($("vibration-toggle").checked) {

        navigator.vibrate?.([
            200,
            100,
            200
        ]);
    }

    if (
        worker &&
        permission() === "granted"
    ) {

        try {

            await worker.showNotification(
                "xPilot Companion",
                {
                    body:
                        $("preview-toggle").checked
                            ? `${message.sender}: ${message.message}`
                            : "New companion message received.",

                    icon: "./icon.svg",

                    tag: "xpilot-" + Date.now(),

                    silent: true,

                    data: {
                        url: "./"
                    }
                }
            );

        } catch {

            $("notification-status").textContent =
                "System notification failed.";
        }
    }
}


/* TEST NOTIFICATION */

$("test-alert").onclick = async () => {

    try {

        await unlock();

    } catch {}

    await notify({
        sender: "TEST_ATC",
        message: "Notification test"
    });

    update();
};


/* SERVICE WORKER */

if ("serviceWorker" in navigator) {

    navigator.serviceWorker
        .register("./sw.js")

        .then(() =>
            navigator.serviceWorker.ready
        )

        .then(registration => {

            worker = registration;

            update();
        })

        .catch(() => {

            update();
        });
}


document.addEventListener(
    "visibilitychange",
    update
);

window.addEventListener(
    "focus",
    update
);

update();


/* PAGE NAVIGATION */

document
    .querySelectorAll(".nav-button")
    .forEach(button => {

        button.onclick = () => {

            document
                .querySelectorAll(".page")
                .forEach(page => {

                    page.classList.toggle(
                        "active",
                        page.id === button.dataset.page
                    );
                });

            document
                .querySelectorAll(".nav-button")
                .forEach(nav => {

                    nav.classList.toggle(
                        "selected",
                        nav === button
                    );
                });
        };
    });


/* PWA INSTALLATION */

window.addEventListener(
    "beforeinstallprompt",
    event => {

        event.preventDefault();

        install = event;
    }
);


$("install-button").onclick = async () => {

    if (install) {

        await install.prompt();

        const choice =
            await install.userChoice;

        $("install-status").textContent =
            choice.outcome;

        install = null;

    } else {

        $("install-status").textContent =
            "Use Chrome menu → Install app " +
            "or Add to Home screen.";
    }
};


window.addEventListener(
    "appinstalled",
    () => {

        $("install-status").textContent =
            "Application installed.";
    }
);


/* FIREBASE CONNECTION STATUS */

onValue(
    ref(db, ".info/connected"),

    snapshot => {

        const connected =
            snapshot.val() === true;

        $("status").textContent =
            connected
                ? "● Cloud connected"
                : "● Cloud disconnected";

        $("status").className =
            "status " +
            (connected ? "online" : "offline");
    }
);


/* CLEAR MESSAGE DISPLAY */

function clear() {

    if (stopMessages) {

        stopMessages();
    }

    stopMessages = null;

    $("messages").textContent =
        "No paired PC yet.";

    $("recent-messages").textContent =
        "No paired PC yet.";

    $("message-count").textContent =
        "0";
}


/* RENDER MESSAGES */

function render(element, entries) {

    element.replaceChildren();

    if (!entries.length) {

        element.textContent =
            "No messages yet.";

        return;
    }

    for (const [, message] of entries) {

        const item =
            document.createElement("div");

        const sender =
            document.createElement("strong");

        const body =
            document.createElement("p");

        const time =
            document.createElement("small");

        item.className = "message";

        sender.textContent =
            message.sender || "Unknown";

        body.textContent =
            message.message || "";

        time.textContent =
            typeof message.timestamp === "number"

                ? new Date(
                    message.timestamp * 1000
                ).toLocaleString()

                : message.timestamp || "";

        item.append(
            sender,
            body,
            time
        );

        element.append(item);
    }
}


/* LIVE MESSAGE LISTENER */

function listen(owner) {

    if (stopMessages) {
        return;
    }

    let initial = true;

    const seen = new Set();

    stopMessages = onValue(

        ref(db, `users/${owner}/messages`),

        snapshot => {

            const entries = Object.entries(
                snapshot.val() || {}
            ).sort(
                ([a], [b]) => b.localeCompare(a)
            );

            const fresh = entries.find(
                ([id]) => !seen.has(id)
            );

            if (!initial && fresh) {

                notify(fresh[1]);
            }

            entries.forEach(([id]) => {

                seen.add(id);
            });

            initial = false;

            $("message-count").textContent =
                entries.length;

            render(
                $("messages"),
                entries
            );

            render(
                $("recent-messages"),
                entries.slice(0, 4)
            );
        },

        () => {

            clear();

            $("messages").textContent =
                "Message access unavailable.";
        }
    );
}


/* DEVICE PAIRING LISTENER */

function watch(
    owner,
    uid,
    pending = false,
    expires = 0
) {

    if (stopPairing) {

        stopPairing();
    }

    clearTimeout(timer);

    clear();

    stopPairing = onValue(

        ref(db, `paired/${owner}/${uid}`),

        snapshot => {

            if (snapshot.val() === true) {

                pending = false;

                clearTimeout(timer);

                localStorage.setItem(
                    "pairedPC",
                    owner
                );

                $("auth-status").textContent =
                    "Device paired successfully";

                $("auth-status").className =
                    "online";

                listen(owner);

            } else {

                localStorage.removeItem(
                    "pairedPC"
                );

                clear();

                $("auth-status").className = "";

                $("auth-status").textContent =
                    pending
                        ? "Waiting for PC approval..."
                        : "No PC paired";
            }
        },

        () => {

            clear();

            $("auth-status").textContent =
                "Unable to verify pairing.";
        }
    );

    if (pending) {

        timer = setTimeout(() => {

            if (pending) {

                stopPairing?.();

                $("auth-status").textContent =
                    "Pairing expired.";
            }

        }, Math.max(
            0,
            expires - Date.now()
        ));
    }
}


/* AUTHENTICATION */

onAuthStateChanged(

    auth,

    async user => {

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
            location.hash.slice(1)
        ).get("pair");

        try {

            if (code) {

                if (
                    !/^[A-Za-z0-9_-]{43}$/.test(code)
                ) {

                    throw new Error(
                        "Invalid pairing code"
                    );
                }

                const snapshot = await get(
                    ref(db, `pairing/${code}`)
                );

                if (!snapshot.exists()) {

                    throw new Error(
                        "Expired pairing code"
                    );
                }

                const pairing = snapshot.val();

                await set(
                    ref(
                        db,
                        `requests/${pairing.owner}/${user.uid}`
                    ),
                    { code }
                );

                history.replaceState(
                    null,
                    "",
                    location.pathname
                );

                watch(
                    pairing.owner,
                    user.uid,
                    true,
                    pairing.expires
                );

            } else {

                const owner =
                    localStorage.getItem("pairedPC");

                if (owner) {

                    watch(
                        owner,
                        user.uid
                    );

                } else {

                    $("auth-status").textContent =
                        "No PC paired";
                }
            }

        } catch {

            $("auth-status").textContent =
                "Pairing failed or expired.";
        }
    }
);
import("./inbox.js").catch(console.error);
