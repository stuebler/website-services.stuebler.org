/*
 * Kontaktformular – Browserlogik
 * Der Parameter "from" wird absichtlich nicht als Formularfeld angezeigt.
 */

const WORKER_URL = "https://kontakt-api.services.stuebler.org";
const SABINE_SOURCES = new Set([
    "loetkurs",
    "amteurfunk",
    "personenbetreuung",
    "sabine"
]);
const ALLOWED_SOURCES = new Set([
    ...SABINE_SOURCES,
    "moritz",
    "network",
    "city",
    "4c",
    "georg"
]);

const params = new URLSearchParams(window.location.search);
const source = (params.get("from") || "").trim().toLowerCase();

const form = document.getElementById("field-form");
const nameInput = document.getElementById("name");
const contactInput = document.getElementById("contact");
const titleInput = document.getElementById("title");
const messageInput = document.getElementById("message");
const submitButton = document.getElementById("submit-button");
const statusElement = document.getElementById("form-status");
const messageCount = document.getElementById("message-count");

const isSabineSource = SABINE_SOURCES.has(source);

function prefill(field, parameter) {
    const value = params.get(parameter);
    if (value !== null) field.value = value;
}

prefill(nameInput, "name");
prefill(contactInput, "contact");
prefill(titleInput, "title");
prefill(messageInput, "message");

contactInput.placeholder = isSabineSource
    ? "E-Mail-Adresse oder Telefonnummer"
    : "name@example.com";
contactInput.autocomplete = isSabineSource ? "off" : "email";
document.querySelector("#contact-field")?.setAttribute("data-source", source);

function updateMessageCount() {
    messageCount.textContent = `${messageInput.value.length} / 50`;
}
messageInput.addEventListener("input", updateMessageCount);
updateMessageCount();

function setError(field, message, errorId) {
    const error = document.getElementById(errorId);
    error.textContent = message;
    field.setAttribute("aria-invalid", message ? "true" : "false");
}

function clearErrors() {
    setError(nameInput, "", "name-error");
    setError(contactInput, "", "contact-error");
    setError(titleInput, "", "title-error");
    setError(messageInput, "", "message-error");
}

function isEmail(value) {
    // Bewusst einfache Plausibilitätsprüfung; die Adresse wird nicht verifiziert.
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && value.length <= 254;
}

function isPhone(value) {
    // Akzeptiert z. B. +43 664 1234567, 0664/1234567 oder 0043...
    const normalized = value.replace(/[\s()./-]/g, "");
    return /^\+?[0-9]{7,15}$/.test(normalized);
}

function validate() {
    clearErrors();
    let valid = true;

    const name = nameInput.value.trim().replace(/\s+/g, " ");
    const contact = contactInput.value.trim();
    const title = titleInput.value.trim();
    const message = messageInput.value.trim();

    const nameParts = name.split(" ").filter(Boolean);
    if (name.length > 100 || nameParts.length < 2 ||
        nameParts.some(part => part.length < 2 || !/[A-Za-zÀ-ÖØ-öø-ÿĀ-ž]/.test(part))) {
        setError(nameInput, "Bitte gib Vor- und Nachnamen ein.", "name-error");
        valid = false;
    }

    const contactValid = isEmail(contact) || (isSabineSource && isPhone(contact));
    if (!contact || !contactValid) {
        setError(
            contactInput,
            isSabineSource
                ? "Bitte gib eine gültige E-Mail-Adresse oder Telefonnummer ein."
                : "Bitte gib eine gültige E-Mail-Adresse ein.",
            "contact-error"
        );
        valid = false;
    }

    if (title.length < 5 || title.length > 100) {
        setError(titleInput, "Der Betreff muss 5 bis 100 Zeichen enthalten.", "title-error");
        valid = false;
    }

    if (message.length < 50 || message.length > 5000) {
        setError(messageInput, "Die Nachricht muss mindestens 50 Zeichen enthalten.", "message-error");
        valid = false;
    }

    return valid;
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    statusElement.textContent = "";
    statusElement.className = "field-status";

    if (!validate()) {
        statusElement.textContent = "Bitte überprüfe deine Eingaben.";
        statusElement.classList.add("error");
        return;
    }

    const turnstileResponse = document.querySelector(
        'input[name="cf-turnstile-response"]'
    )?.value;

    if (!turnstileResponse) {
        statusElement.textContent = "Bitte bestätige zuerst die Sicherheitsprüfung.";
        statusElement.classList.add("error");
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Wird gesendet ...";

    try {
        const response = await fetch(`${WORKER_URL}/submit`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                from: source,
                name: nameInput.value.trim(),
                contact: contactInput.value.trim(),
                title: titleInput.value.trim(),
                message: messageInput.value.trim(),
                turnstileToken: turnstileResponse,
                website: document.getElementById("website").value
            })
        });

        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok) {
            throw new Error(result.error || "Die Nachricht konnte nicht gesendet werden.");
        }

        form.reset();
        updateMessageCount();
        if (window.turnstile) window.turnstile.reset();

        statusElement.textContent =
            "Ihre Nachricht wurde erfolgreich übermittelt. Wir setzen uns so bald wie möglich mit Ihnen in Verbindung.";
        statusElement.classList.add("success");
    } catch (error) {
        statusElement.textContent = error.message || "Es ist ein Fehler aufgetreten. Bitte versuche es später erneut.";
        statusElement.classList.add("error");
        if (window.turnstile) window.turnstile.reset();
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Nachricht senden";
    }
});
