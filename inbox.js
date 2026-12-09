
import {
    getApp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import {
    getAuth
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import {
    getDatabase,
    ref,
    remove,
    get
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js";


const button = document.createElement("button");

button.textContent = "Clear Inbox";

button.style.background = "#991b1b";
button.style.color = "#ffffff";
button.style.marginTop = "12px";

const status = document.createElement("p");

status.style.fontSize = "13px";
status.style.color = "#94a3b8";

const messages = document.getElementById("messages");

messages.after(button, status);


button.onclick = async () => {

    const owner = localStorage.getItem("pairedPC");

    const app = getApp();

    const auth = getAuth(app);

    const db = getDatabase(app);

    const user = auth.currentUser;

    if (!owner || !user) {

        status.textContent = "No paired PC.";

        return;
    }

    const approved = confirm(
        "Delete all stored messages from every " +
        "device paired with this PC?"
    );

    if (!approved) {
        return;
    }

    button.disabled = true;

    status.textContent = "Clearing inbox...";

    try {

        const pairing = await get(
            ref(
                db,
                `paired/${owner}/${user.uid}`
            )
        );

        if (pairing.val() !== true) {

            throw new Error("Device not paired");
        }

        await remove(
            ref(
                db,
                `users/${owner}/messages`
            )
        );

        status.textContent =
            "Inbox cleared successfully.";

    } catch (error) {

        status.textContent =
            "Unable to clear inbox.";

        console.error(error);

    } finally {

        button.disabled = false;
    }
};
