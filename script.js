"use strict";

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

// Identifiants EmailJS à remplacer par les tiens (voir la procédure de configuration).
// La clé publique est faite pour être visible dans le navigateur : ne mets jamais ici
// la clé privée (Access Token) d'EmailJS.
const EMAILJS_CONFIG = Object.freeze({
  publicKey: "crxGZtX6eetWUxW7_",
  serviceId: "service_442ykdi",
  templateId: "template_2xzi3ds",
});

// Délai minimal entre deux envois, appliqué par le SDK EmailJS (anti-spam côté navigateur).
const SEND_THROTTLE_MS = 10000;

// Liste des activités proposées. L'identifiant sert de valeur au bouton radio,
// le libellé est ce qui apparaît à l'écran et dans le mail.
const ACTIVITIES = Object.freeze([
  { id: "shopping", label: "Journée shopping", description: "Une journée dans les magasins de ton choix." },
  { id: "spa", label: "Après-midi spa", description: "Massage, hammam ou bain à remous, tranquillement en amoureux." },
  { id: "cuisine", label: "Cuisine à deux", description: "On choisit une recette et on la prépare ensemble, de l'entrée au dessert." },
  { id: "plateau-tele", label: "Plateau télé", description: "Film ou série au choix, plaid, snacks et aucune contrainte." },
  { id: "restaurant", label: "Restaurant", description: "Un dîner dans l'endroit que tu choisis." },
  { id: "week-end", label: "Week-end surprise", description: "Une escapade d'une ou deux nuits, dans le lieu que tu choisis." },
  { id: "jeux", label: "Soirée jeux", description: "Jeux de société : tu choisis le jeu." },
  { id: "atelier", label: "Atelier créatif", description: "Poterie, peinture, cocktails ou pâtisserie, à deux." },
  { id: "balade", label: "Balade et pique-nique", description: "Une sortie nature ou en montagne, pique-nique inclus." },
  { id: "sortie", label: "Cinéma ou spectacle", description: "Films, théâtre, concert ou humoriste." },
]);

// Paramètres de fuite du bouton « Non »
const MOVE_MARGIN_PX = 8;
const MOVE_MAX_ATTEMPTS = 25;
const MIN_MOVE_DISTANCE_PX = 90;
const YES_BUTTON_CLEARANCE_PX = 16;

const SUBMIT_LABEL_IDLE = "Valider mon choix";
const SUBMIT_LABEL_SENDING = "Envoi en cours...";

/* ------------------------------------------------------------------ */
/* Éléments du DOM                                                     */
/* ------------------------------------------------------------------ */

const screens = Object.freeze({
  invite: document.getElementById("screen-invite"),
  choice: document.getElementById("screen-choice"),
  done: document.getElementById("screen-done"),
});

const yesButton = document.getElementById("btn-yes");
const noButton = document.getElementById("btn-no");
const noSlot = document.getElementById("no-slot");
const choiceForm = document.getElementById("choice-form");
const activityList = document.getElementById("activity-list");
const submitButton = document.getElementById("btn-submit");
const formMessage = document.getElementById("form-message");
const doneText = document.getElementById("done-text");

/* ------------------------------------------------------------------ */
/* État                                                                */
/* ------------------------------------------------------------------ */

let hasNoButtonMoved = false;
let noButtonPosition = { left: 0, top: 0 };
let isSending = false;

/* ------------------------------------------------------------------ */
/* Navigation entre les écrans                                         */
/* ------------------------------------------------------------------ */

function showScreen(name) {
  for (const [screenName, element] of Object.entries(screens)) {
    element.hidden = screenName !== name;
  }
  // Place le focus sur le titre pour que les lecteurs d'écran annoncent le nouvel écran
  screens[name].querySelector("h1, h2").focus();
}

/* ------------------------------------------------------------------ */
/* Bouton « Non » qui fuit                                             */
/* ------------------------------------------------------------------ */

function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

function rectanglesOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

// Sort le bouton du flux en conservant sa place visuelle et sa position actuelle
function detachNoButton() {
  const rect = noButton.getBoundingClientRect();

  // Le conteneur garde la taille du bouton pour que « Oui » ne se décale pas
  noSlot.style.width = `${rect.width}px`;
  noSlot.style.height = `${rect.height}px`;

  noButton.style.left = `${rect.left}px`;
  noButton.style.top = `${rect.top}px`;
  noButton.classList.add("is-floating");
  // Force le navigateur à enregistrer la position de départ pour animer le premier déplacement
  void noButton.offsetWidth;

  noButtonPosition = { left: rect.left, top: rect.top };
  hasNoButtonMoved = true;
}

function moveNoButton() {
  if (screens.invite.hidden) {
    return;
  }
  if (!hasNoButtonMoved) {
    detachNoButton();
  }

  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight;
  const buttonWidth = noButton.offsetWidth;
  const buttonHeight = noButton.offsetHeight;
  const maxLeft = Math.max(MOVE_MARGIN_PX, viewportWidth - buttonWidth - MOVE_MARGIN_PX);
  const maxTop = Math.max(MOVE_MARGIN_PX, viewportHeight - buttonHeight - MOVE_MARGIN_PX);

  // Zone interdite : le bouton « Oui » et une marge autour de lui
  const yesRect = yesButton.getBoundingClientRect();
  const forbiddenZone = {
    left: yesRect.left - YES_BUTTON_CLEARANCE_PX,
    top: yesRect.top - YES_BUTTON_CLEARANCE_PX,
    right: yesRect.right + YES_BUTTON_CLEARANCE_PX,
    bottom: yesRect.bottom + YES_BUTTON_CLEARANCE_PX,
  };

  // On tire des positions au hasard jusqu'à en trouver une assez éloignée de l'actuelle
  // et qui ne recouvre pas « Oui ». Si aucune ne convient après plusieurs essais,
  // la dernière position tirée est utilisée.
  let candidate = { left: MOVE_MARGIN_PX, top: MOVE_MARGIN_PX };
  for (let attempt = 0; attempt < MOVE_MAX_ATTEMPTS; attempt += 1) {
    candidate = {
      left: randomBetween(MOVE_MARGIN_PX, maxLeft),
      top: randomBetween(MOVE_MARGIN_PX, maxTop),
    };
    const distance = Math.hypot(
      candidate.left - noButtonPosition.left,
      candidate.top - noButtonPosition.top
    );
    const candidateRect = {
      left: candidate.left,
      top: candidate.top,
      right: candidate.left + buttonWidth,
      bottom: candidate.top + buttonHeight,
    };
    if (distance >= MIN_MOVE_DISTANCE_PX && !rectanglesOverlap(candidateRect, forbiddenZone)) {
      break;
    }
  }

  noButtonPosition = candidate;
  noButton.style.left = `${candidate.left}px`;
  noButton.style.top = `${candidate.top}px`;
}

function bindNoButtonEvents() {
  // Souris : le bouton s'échappe dès que le curseur l'approche
  noButton.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") {
      moveNoButton();
    }
  });

  // Doigt ou stylet : il s'échappe au moment du toucher
  noButton.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    moveNoButton();
  });

  // Filet de sécurité (clavier : Entrée ou Espace) : le clic n'est jamais validé
  noButton.addEventListener("click", (event) => {
    event.preventDefault();
    moveNoButton();
  });

  // Rotation de l'écran ou redimensionnement : on ramène le bouton dans la zone visible
  window.addEventListener("resize", () => {
    if (hasNoButtonMoved) {
      moveNoButton();
    }
  });
}

/* ------------------------------------------------------------------ */
/* Choix de l'activité                                                 */
/* ------------------------------------------------------------------ */

// Construit la liste avec textContent (jamais innerHTML) : aucun risque d'injection
function renderActivities() {
  const fragment = document.createDocumentFragment();

  for (const activity of ACTIVITIES) {
    const option = document.createElement("label");
    option.className = "activity-option";

    const input = document.createElement("input");
    input.type = "radio";
    input.name = "activity";
    input.value = activity.id;

    const body = document.createElement("span");
    body.className = "activity-body";

    const title = document.createElement("span");
    title.className = "activity-title";
    title.textContent = activity.label;

    const description = document.createElement("span");
    description.className = "activity-description";
    description.textContent = activity.description;

    body.append(title, description);
    option.append(input, body);
    fragment.append(option);
  }

  activityList.append(fragment);
}

// Retourne l'activité cochée en la relisant dans la liste de référence,
// pour ne jamais se fier à une valeur modifiée dans le navigateur
function getSelectedActivity() {
  const checkedInput = choiceForm.querySelector('input[name="activity"]:checked');
  if (!checkedInput) {
    return null;
  }
  return ACTIVITIES.find((activity) => activity.id === checkedInput.value) ?? null;
}

function showMessage(text) {
  formMessage.textContent = text;
}

/* ------------------------------------------------------------------ */
/* Envoi du mail                                                       */
/* ------------------------------------------------------------------ */

function isEmailConfigured() {
  return Object.values(EMAILJS_CONFIG).every(
    (value) => typeof value === "string" && value !== "" && !value.startsWith("VOTRE_")
  );
}

function initEmailService() {
  if (typeof emailjs === "undefined") {
    console.error("Le SDK EmailJS n'a pas pu être chargé (réseau ou bloqueur de contenu).");
    return;
  }
  if (!isEmailConfigured()) {
    console.error("Les identifiants EmailJS ne sont pas renseignés dans script.js.");
    return;
  }
  emailjs.init({
    publicKey: EMAILJS_CONFIG.publicKey,
    limitRate: { throttle: SEND_THROTTLE_MS },
  });
}

// Les clés de l'objet doivent correspondre aux variables du modèle EmailJS : {{activity}} et {{sent_at}}
async function sendChoice(activity) {
  if (typeof emailjs === "undefined" || !isEmailConfigured()) {
    throw new Error("Service d'envoi indisponible ou non configuré.");
  }
  return emailjs.send(EMAILJS_CONFIG.serviceId, EMAILJS_CONFIG.templateId, {
    activity: activity.label,
    sent_at: new Date().toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" }),
  });
}

async function handleSubmit(event) {
  event.preventDefault();
  if (isSending) {
    return;
  }

  const activity = getSelectedActivity();
  if (!activity) {
    showMessage("Choisis une activité avant de valider.");
    return;
  }

  isSending = true;
  submitButton.disabled = true;
  submitButton.textContent = SUBMIT_LABEL_SENDING;
  showMessage("");

  try {
    await sendChoice(activity);
    doneText.textContent = `Ton choix : ${activity.label}`;
    showScreen("done");
  } catch (error) {
    // Détail technique réservé à la console ; le message affiché reste générique
    console.error("Échec de l'envoi du mail :", error);
    showMessage("L'envoi n'a pas fonctionné. Réessaie dans quelques secondes, ou préviens-moi.");
    submitButton.disabled = false;
    submitButton.textContent = SUBMIT_LABEL_IDLE;
  } finally {
    isSending = false;
  }
}

/* ------------------------------------------------------------------ */
/* Initialisation                                                      */
/* ------------------------------------------------------------------ */

renderActivities();
initEmailService();
bindNoButtonEvents();

yesButton.addEventListener("click", () => showScreen("choice"));

// Active le bouton de validation dès qu'une activité est cochée
choiceForm.addEventListener("change", () => {
  submitButton.disabled = isSending || getSelectedActivity() === null;
  showMessage("");
});

choiceForm.addEventListener("submit", handleSubmit);
