
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getDatabase, ref, get, set, remove, onValue } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";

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

let enabled = localStorage.getItem("alertsEnabled") === "true";

let audio = null;
let worker = null;
let busy = false;
let install = null;

let stopMessages = null;
let stopPairing = null;
let timer = null;

let activeOwner = null;
let inboxBusy = false;
let messageCount = 0;


/* MASTER NOTIFICATION SWITCH */

const master = document.createElement("input");

master.type = "checkbox";
master.checked = enabled;

const label = document.createElement("label");

label.className = "setting";
label.append("Enable notifications", master);

$("sound-toggle")
    .closest(".card")
    .insertBefore(
        label,
        $("sound-toggle").closest("label")
    );


/* CLEAR INBOX BUTTON */

const clearButton = document.createElement("button");

clearButton.id = "clear-inbox";
clearButton.textContent = "Clear Inbox";

clearButton.style.background = "#991b1b";
clearButton.style.color = "#ffffff";
clearButton.style.marginTop = "12px";
clearButton.style.width = "100%";

const clearStatus = document.createElement("p");

clearStatus.style.fontSize = "13px";
clearStatus.style.color = "#94a3b8";
clearStatus.style.marginTop = "8px";

$("messages").after(clearButton, clearStatus);

function updateInboxButton() {
    clearButton.disabled =
        !activeOwner ||
        inboxBusy ||
        messageCount === 0;
}

updateInboxButton();

clearButton.onclick = async () => {

    if (inboxBusy) return;

    const owner = activeOwner;
    const user = auth.currentUser;

    if (!owner || !user) {
        clearStatus.textContent = "No paired PC.";
        return;
    }

    const approved = confirm(
        "Delete all stored messages?\n\n" +
        "This clears the inbox on every device " +
        "paired with this PC."
    );

    if (!approved) return;

    inboxBusy = true;
    updateInboxButton();

    clearStatus.textContent = "Clearing inbox...";

    try {

        const pairing = await get(
            ref(db, `paired/${owner}/${user.uid}`)
        );

        if (
            pairing.val() !== true ||
            activeOwner !== owner
        ) {
            throw new Error("Device not paired");
        }

        await remove(
            ref(db, `users/${owner}/messages`)
        );

        clearStatus.style.color = "#22c55e";
        clearStatus.textContent =
            "Inbox cleared successfully.";

    } catch (error) {

        clearStatus.style.color = "#f87171";
        clearStatus.textContent =
            "Unable to clear inbox. Check connection and database permissions.";

        console.error(error);

    } finally {

        inboxBusy = false;
        updateInboxButton();
    }
};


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
        ready ? "ON" : enabled ? "SETUP" : "OFF";

    $("alert-status").classList.toggle(
        "online",
        ready
    );

    const button = $("enable-alerts");

    button.hidden = ready;
    button.style.display = ready ? "none" : "";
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
            "Allow notifications in browser site settings.";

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

    if (!$("sound-toggle").checked) return;

    const AudioClass =
        window.AudioContext ||
        window.webkitAudioContext;

    if (!AudioClass) return;

    if (!audio) {
        audio = new AudioClass();
        audio.onstatechange = update;
    }

    await audio.resume();
}

async function enable() {

    if (busy) return;

    busy = true;
    save(true);

    try {

        const audioTask =
            unlock().catch(() => {});

        if (permission() === "default") {
            await Notification.requestPermission();
        }

        await audioTask;

    } catch (error) {

        console.error(error);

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
        stopAlert();
    }
};


/* NOTIFICATION PREFERENCES */

for (const name of [
    "sound",
    "vibration",
    "preview"
]) {

    const element = $(`${name}-toggle`);
    const saved = localStorage.getItem(name);

    if (saved !== null) {
        element.checked = saved === "true";
    }

    element.onchange = async () => {

        localStorage.setItem(
            name,
            String(element.checked)
        );

        if (name === "sound") {

            if (!element.checked) {
                stopAlert();
            } else {
                try {
                    await unlock();
                } catch {}
            }
        }

        if (name === "vibration" && !element.checked) {
            navigator.vibrate?.(0);
        }

        update();
    };
}


/* AVIATION ALERT ENGINE */

let alertNodes = [];
let alertTimer = null;

const silence = document.createElement("button");

silence.id = "silence-alert";
silence.textContent = "SILENCE ALERT";
silence.hidden = true;

silence.style.cssText = `
    position: fixed;
    top: 12px;
    left: 5%;
    width: 90%;
    z-index: 9999;
    background: #991b1b;
    color: #ffffff;
    padding: 16px;
    border: 1px solid #ef4444;
    border-radius: 12px;
    font-size: 16px;
    font-weight: 700;
    box-shadow: 0 4px 24px rgba(0,0,0,0.35);
    display: none;
`;

document.body.append(silence);

function stopAlert() {

    clearTimeout(alertTimer);
    alertTimer = null;

    for (const node of alertNodes) {

        try {
            node.stop();
        } catch {}

        try {
            node.disconnect();
        } catch {}
    }

    alertNodes = [];

    navigator.vibrate?.(0);

    silence.hidden = true;
    silence.style.display = "none";
}

silence.onclick = stopAlert;

function tone() {

    stopAlert();

    if (!$("sound-toggle").checked) return;
    if (audio?.state !== "running") return;

    const base = audio.currentTime + 0.04;

    const bursts = 6;
    const interval = 1.5;

    for (let burst = 0; burst < bursts; burst++) {

        for (let note = 0; note < 2; note++) {

            const start =
                base +
                burst * interval +
                note * 0.36;

            const oscillator =
                audio.createOscillator();

            const gain =
                audio.createGain();

            oscillator.type = "sine";

            oscillator.frequency.value =
                note === 0 ? 920 : 1180;

            oscillator.connect(gain);
            gain.connect(audio.destination);

            gain.gain.setValueAtTime(
                0.001,
                start
            );

            gain.gain.exponentialRampToValueAtTime(
                0.22,
                start + 0.035
            );

            gain.gain.setValueAtTime(
                0.22,
                start + 0.25
            );

            gain.gain.exponentialRampToValueAtTime(
                0.001,
                start + 0.32
            );

            oscillator.start(start);
            oscillator.stop(start + 0.33);

            oscillator.onended = () => {
                oscillator.disconnect();
                gain.disconnect();
            };

            alertNodes.push(oscillator);
        }
    }

    silence.hidden = false;
    silence.style.display = "block";

    alertTimer = setTimeout(
        stopAlert,
        8500
    );
}


/* DISPLAY NOTIFICATION */

async function notify(message, id = null) {

    if (!enabled) return;

    tone();

    if ($("vibration-toggle").checked) {

        navigator.vibrate?.([
            250, 110, 250,
            890,
            250, 110, 250
        ]);
    }

    if (
        worker &&
        permission() === "granted"
    ) {

        const preview =
            $("preview-toggle").checked;

        const sender =
            message.sender || "Unknown sender";

        const title = preview
            ? `${sender} — Private message`
            : "xPilot Companion";

        const body = preview
            ? message.message || "New message received."
            : "New companion message received.";

        try {

            await worker.showNotification(
                title,
                {
                    body: body,
                    icon: "./icon.svg",
                    tag: "xpilot-" + (
                        id || Date.now()
                    ),
                    silent: true,
                    data: {
                        url: "./"
                    }
                }
            );

        } catch (error) {

            $("notification-status").textContent =
                "System notification failed.";

            console.error(error);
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
        message: "Notification test successful."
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

        .catch(error => {

            console.error(error);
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
            "Use your browser menu to install the app " +
            "or add it to your home screen.";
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

    stopAlert();

    if (stopMessages) {
        stopMessages();
    }

    stopMessages = null;
    activeOwner = null;
    messageCount = 0;

    $("messages").textContent =
        "No paired PC yet.";

    $("recent-messages").textContent =
        "No paired PC yet.";

    $("message-count").textContent = "0";

    clearStatus.textContent = "";

    updateInboxButton();
}


/* RENDER MESSAGES */

function render(element, entries) {

    element.replaceChildren();

    if (!entries.length) {

        element.textContent = "No messages yet.";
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

        item.append(sender, body, time);
        element.append(item);
    }
}


/* LIVE MESSAGE LISTENER */

function listen(owner) {

    if (
        stopMessages &&
        activeOwner === owner
    ) return;

    if (stopMessages) {
        stopMessages();
    }

    activeOwner = owner;

    let initial = true;
    let seen = new Set();

    stopMessages = onValue(

        ref(db, `users/${owner}/messages`),

        snapshot => {

            if (activeOwner !== owner) return;

            const entries = Object.entries(
                snapshot.val() || {}
            )
            .filter(([, message]) =>
                message &&
                typeof message === "object"
            )
            .sort(([a], [b]) =>
                b.localeCompare(a)
            );

            const fresh = entries.filter(
                ([id]) => !seen.has(id)
            );

            if (!initial && fresh.length) {

                notify(
                    fresh[0][1],
                    fresh[0][0]
                );
            }

            seen = new Set(
                entries.map(([id]) => id)
            );

            initial = false;
            messageCount = entries.length;

            $("message-count").textContent =
                messageCount;

            render(
                $("messages"),
                entries
            );

            render(
                $("recent-messages"),
                entries.slice(0, 4)
            );

            updateInboxButton();
        },

        error => {

            clear();

            $("messages").textContent =
                "Message access unavailable.";

            console.error(error);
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

        error => {

            clear();

            $("auth-status").textContent =
                "Unable to verify pairing.";

            console.error(error);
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

            stopPairing?.();
            stopPairing = null;

            clearTimeout(timer);
            clear();

            try {

                await signInAnonymously(auth);

            } catch (error) {

                $("auth-status").textContent =
                    "Authentication failed.";

                console.error(error);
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

                    watch(owner, user.uid);

                } else {

                    $("auth-status").textContent =
                        "No PC paired";
                }
            }

        } catch (error) {

            $("auth-status").textContent =
                "Pairing failed or expired.";

            console.error(error);
        }
    }
);

console.log("xPilot Companion Web v0.8.4 loaded");
