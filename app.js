(() => {
  const STORAGE_KEY = "our-little-story-v1";
  const defaults = {
    recipient: "my favorite person",
    sender: "Yours, always",
    anniversary: "Our anniversary",
    messages: [
      "Somewhere along the way, you became my favorite hello, my safest place, and the person I want to tell every little thing to. Loving you makes the ordinary days feel like my favorite ones.",
      "I love your laugh, the way you care, and all the tiny things that make you unmistakably you. Thank you for making room for me in your heart, and for making mine feel so much more like home.",
      "No matter how many anniversaries we celebrate, I hope you always know this: I would find you, choose you, and love you again. Today, tomorrow, and in every little moment in between."
    ],
    photos: ["", "", ""]
  };

  const pageDetails = [
    { kicker: "A little reminder", title: "In case I don't say it enough" },
    { kicker: "My favorite feeling", title: "You make life feel softer" },
    { kicker: "And one promise", title: "I'd choose you all over again" }
  ];

  const $ = (selector) => document.querySelector(selector);
  const envelopeScreen = $("#envelopeScreen");
  const letterScreen = $("#letterScreen");
  const surpriseScreen = $("#surpriseScreen");
  const editorBackdrop = $("#editorBackdrop");
  const photoSlots = $("#photoSlots");
  let state = readSavedState();
  let pageIndex = 0;
  let toastTimer;

  function readSavedState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return structuredClone(defaults);
      return {
        recipient: stringOrDefault(saved.recipient, defaults.recipient),
        sender: stringOrDefault(saved.sender, defaults.sender),
        anniversary: stringOrDefault(saved.anniversary, defaults.anniversary),
        messages: defaults.messages.map((message, index) =>
          typeof saved.messages?.[index] === "string" ? saved.messages[index] : message
        ),
        photos: defaults.photos.map((photo, index) =>
          typeof saved.photos?.[index] === "string" ? saved.photos[index] : photo
        )
      };
    } catch {
      return structuredClone(defaults);
    }
  }

  function stringOrDefault(value, fallback) {
    return typeof value === "string" && value.trim() ? value.trim() : fallback;
  }

  function applyPhotoBackgrounds() {
    [".photo-one", ".photo-two", ".photo-three"].forEach((selector, index) => {
      const layer = $(selector);
      layer.style.backgroundImage = state.photos[index]
        ? 'linear-gradient(120deg, rgba(32, 22, 29, .16), rgba(32, 22, 29, .1)), url("' + state.photos[index] + '")'
        : "none";
    });
  }

  function updatePersonalDetails() {
    const recipient = state.recipient.trim() || defaults.recipient;
    $("#recipientIntro").textContent = recipient;
    $("#recipientCaption").textContent = recipient;
    $("#anniversaryLabel").textContent = state.anniversary.trim() || defaults.anniversary;
    document.title = "For " + recipient + " — a little love letter";
  }

  function renderPage(animate = true) {
    const detail = pageDetails[pageIndex];
    const card = $("#letterCard");
    if (animate) {
      card.classList.remove("page-change");
      void card.offsetWidth;
      card.classList.add("page-change");
    }
    $("#pageCount").innerHTML = ("0" + (pageIndex + 1)).slice(-2) + " <i>/</i> 03";
    $("#pageProgress").style.width = (((pageIndex + 1) / 3) * 100) + "%";
    $("#pageKicker").textContent = detail.kicker;
    $("#pageTitle").textContent = detail.title;
    $("#pageMessage").textContent = state.messages[pageIndex];
    $("#signature").textContent = pageIndex === 2 ? "With all my love, " + state.sender : "";
    $("#tapHint").textContent = pageIndex < 2 ? "tap anywhere to turn the page" : "one last little surprise";
    const nextButton = $("#nextPage");
    if (pageIndex === 2) {
      nextButton.classList.add("surprise-cta");
      nextButton.innerHTML = '<span>Ngadi Babi</span><span class="button-heart" aria-hidden="true">♡</span>';
      nextButton.setAttribute("aria-label", "Open the Ngadi Babi sunflower surprise");
    } else {
      nextButton.classList.remove("surprise-cta");
      nextButton.innerHTML = '<span>Turn the page</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7"/></svg>';
      nextButton.setAttribute("aria-label", "Turn to the next page");
    }
  }

  function openLetter() {
    if (!letterScreen.hidden) return;
    envelopeScreen.classList.add("is-opening");
    window.setTimeout(() => {
      envelopeScreen.hidden = true;
      letterScreen.hidden = false;
      pageIndex = 0;
      updatePersonalDetails();
      renderPage(false);
    }, 640);
  }

  function advance() {
    if (letterScreen.hidden) return;
    if (pageIndex < 2) {
      pageIndex += 1;
      renderPage();
    } else {
      showSurprise();
    }
  }

  function showSurprise() {
    letterScreen.hidden = true;
    surpriseScreen.hidden = false;
    surpriseScreen.classList.remove("is-revealing");
    void surpriseScreen.offsetWidth;
    surpriseScreen.classList.add("is-revealing");
    showerSunflowerPetals();
  }

  function restartExperience() {
    surpriseScreen.hidden = true;
    surpriseScreen.classList.remove("is-revealing");
    envelopeScreen.hidden = false;
    envelopeScreen.classList.remove("is-opening");
    letterScreen.hidden = true;
    pageIndex = 0;
    updatePersonalDetails();
  }

  function makeAmbient() {
    const holder = $("#ambient");
    const symbols = ["♡", "✧", "·", "♡", "✦"];
    for (let i = 0; i < 22; i += 1) {
      const particle = document.createElement("span");
      particle.className = "ambient-particle";
      particle.textContent = symbols[i % symbols.length];
      particle.style.left = ((i * 43 + 7) % 100) + "%";
      particle.style.setProperty("--duration", (14 + ((i * 7) % 13)) + "s");
      particle.style.setProperty("--delay", (-((i * 11) % 24)) + "s");
      particle.style.setProperty("--particle-size", (11 + ((i * 3) % 14)) + "px");
      particle.style.setProperty("--drift", (((i * 31) % 90) - 45) + "px");
      holder.appendChild(particle);
    }
  }

  function showerSunflowerPetals() {
    const symbols = ["✦", "✧", "❋"];
    for (let i = 0; i < 28; i += 1) {
      const petal = document.createElement("span");
      petal.className = "petal-drift";
      petal.textContent = symbols[i % symbols.length];
      petal.style.left = ((i * 37 + 3) % 100) + "%";
      petal.style.setProperty("--fall-duration", (5.5 + ((i * 5) % 45) / 10) + "s");
      petal.style.setProperty("--fall-delay", (((i * 13) % 25) / 10) + "s");
      petal.style.setProperty("--fall-drift", (((i * 29) % 180) - 90) + "px");
      petal.addEventListener("animationend", () => petal.remove(), { once: true });
      document.body.appendChild(petal);
    }
  }

  function svgElement(tag, attributes = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  }

  function makeFlower(cx, cy, scale, rotation, index) {
    const group = svgElement("g", {
      transform: "translate(" + cx + " " + cy + ") rotate(" + rotation + ") scale(" + scale + ")"
    });
    const face = svgElement("g", {
      class: "flower-head",
      style: "--bob-duration:" + (4.1 + (index % 4) * 0.4) + "s;--bob-delay:" + ((index % 5) * -0.45) + "s"
    });
    const outer = svgElement("g");
    const inner = svgElement("g", { opacity: ".92", transform: "rotate(11) scale(.86)" });
    for (let i = 0; i < 16; i += 1) {
      const angle = i * 22.5;
      const petal = svgElement("ellipse", {
        class: "flower-petal",
        cx: "0",
        cy: "-36",
        rx: "8.1",
        ry: "19.5",
        transform: "rotate(" + angle + ")",
        fill: i % 3 === 0 ? "url(#petalLight)" : "url(#petalGold)"
      });
      outer.appendChild(petal);
      const secondPetal = svgElement("ellipse", {
        class: "flower-petal",
        cx: "0",
        cy: "-31",
        rx: "7.1",
        ry: "16.5",
        transform: "rotate(" + (angle + 11.25) + ")",
        fill: i % 2 === 0 ? "url(#petalLight)" : "url(#petalGold)"
      });
      inner.appendChild(secondPetal);
    }
    face.append(outer, inner);
    face.appendChild(svgElement("circle", { cx: "0", cy: "0", r: "24.5", fill: "url(#seedCenter)", stroke: "#9b6a3c", "stroke-width": "1.3" }));
    const seeds = svgElement("g", { "clip-path": "circle(22px at 0px 0px)" });
    for (let i = 0; i < 37; i += 1) {
      const angle = i * 2.39996;
      const radius = Math.sqrt(i / 37) * 20.5;
      seeds.appendChild(svgElement("circle", {
        class: "seed",
        cx: (Math.cos(angle) * radius).toFixed(2),
        cy: (Math.sin(angle) * radius).toFixed(2),
        r: i % 5 === 0 ? "1.25" : ".8"
      }));
    }
    face.appendChild(seeds);
    face.appendChild(svgElement("circle", { cx: "0", cy: "0", r: "24.5", fill: "none", stroke: "rgba(35,25,19,.42)", "stroke-width": ".8" }));
    group.appendChild(face);
    return group;
  }

  function drawBouquet() {
    const flowers = [
      [320, 112, 1.04, -3], [238, 168, .98, 5], [402, 168, .98, -4],
      [157, 232, .91, 4], [266, 230, .98, -2], [374, 230, .98, 3], [483, 232, .91, -5],
      [207, 303, .95, -2], [320, 291, 1.02, 3], [433, 303, .95, -3],
      [250, 366, .88, 4], [320, 378, .9, -4], [390, 366, .88, 2]
    ];
    const stems = $("#stemLayer");
    const flowerLayer = $("#flowerLayer");
    flowers.forEach(([x, y, scale], index) => {
      const curve = ((index % 3) - 1) * 19;
      stems.appendChild(svgElement("path", {
        d: "M " + x + " " + (y + 20 * scale) + " C " + (x + curve) + " " + (y + 155) + ", " + (320 - curve * 0.4) + " " + (y + 225) + ", 320 506",
        fill: "none",
        stroke: index % 3 === 0 ? "#506341" : "#65774a",
        "stroke-width": index % 4 === 0 ? "4.2" : "3.1",
        "stroke-linecap": "round"
      }));
      if (index % 2 === 0) {
        const leafY = y + 93;
        const direction = index % 4 === 0 ? -1 : 1;
        const leaf = svgElement("path", {
          d: "M " + x + " " + leafY + " C " + (x + direction * 13) + " " + (leafY - 17) + ", " + (x + direction * 33) + " " + (leafY - 14) + ", " + (x + direction * 39) + " " + (leafY - 1) + " C " + (x + direction * 22) + " " + (leafY + 11) + ", " + (x + direction * 9) + " " + (leafY + 8) + ", " + x + " " + leafY + "Z",
          fill: "url(#leafGreen)",
          stroke: "#344936",
          "stroke-width": ".8"
        });
        stems.appendChild(leaf);
        stems.appendChild(svgElement("path", {
          d: "M " + (x + direction * 2) + " " + leafY + " Q " + (x + direction * 19) + " " + leafY + " " + (x + direction * 35) + " " + (leafY - 2),
          fill: "none",
          stroke: "rgba(223,221,165,.46)",
          "stroke-width": "1"
        }));
      }
    });
    flowers
      .map((flower, index) => ({ flower, index }))
      .sort((a, b) => a.flower[1] - b.flower[1])
      .forEach(({ flower, index }) => flowerLayer.appendChild(makeFlower(flower[0], flower[1], flower[2], flower[3], index)));
  }

  function openEditor() {
    $("#recipientInput").value = state.recipient;
    $("#senderInput").value = state.sender;
    $("#anniversaryInput").value = state.anniversary;
    $("#messageFields").replaceChildren();
    pageDetails.forEach((page, index) => {
      const row = document.createElement("div");
      row.className = "message-editor";
      const number = document.createElement("span");
      number.className = "message-editor-number";
      number.textContent = ("0" + (index + 1)).slice(-2);
      const label = document.createElement("label");
      label.textContent = page.title;
      const textarea = document.createElement("textarea");
      textarea.id = "messageInput" + index;
      textarea.maxLength = 700;
      textarea.value = state.messages[index];
      label.appendChild(textarea);
      row.append(number, label);
      $("#messageFields").appendChild(row);
    });
    drawPhotoSlots();
    editorBackdrop.hidden = false;
    document.body.style.overflow = "hidden";
    $("#recipientInput").focus();
  }

  function closeEditor() {
    editorBackdrop.hidden = true;
    document.body.style.overflow = "";
    $("#openEditor").focus();
  }

  function drawPhotoSlots() {
    photoSlots.replaceChildren();
    state.photos.forEach((photo, index) => {
      const slot = document.createElement("div");
      slot.className = "photo-slot";
      const preview = document.createElement("div");
      preview.className = "photo-slot-preview";
      if (photo) preview.style.backgroundImage = 'url("' + photo + '")';
      slot.appendChild(preview);

      if (!photo) {
        const icon = document.createElement("span");
        icon.className = "empty-slot-icon";
        icon.textContent = "♡";
        slot.appendChild(icon);
      }

      const input = document.createElement("input");
      input.className = "slot-file";
      input.type = "file";
      input.accept = "image/*";
      input.id = "photoFile" + index;
      input.setAttribute("aria-label", "Choose background photo " + (index + 1));
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          state.photos[index] = await compressImage(file);
          drawPhotoSlots();
        } catch {
          showToast("That photo could not be opened. Try a JPG or PNG.");
        }
      });
      slot.appendChild(input);

      const labels = document.createElement("div");
      labels.className = "photo-slot-label";
      const title = document.createElement("span");
      title.textContent = "Memory " + (index + 1);
      const actions = document.createElement("span");
      const choose = document.createElement("button");
      choose.className = "slot-action";
      choose.type = "button";
      choose.textContent = photo ? "Replace" : "Add a photo";
      choose.addEventListener("click", () => input.click());
      actions.appendChild(choose);
      if (photo) {
        const remove = document.createElement("button");
        remove.className = "slot-action";
        remove.type = "button";
        remove.textContent = "Remove";
        remove.style.marginLeft = "5px";
        remove.addEventListener("click", () => {
          state.photos[index] = "";
          drawPhotoSlots();
        });
        actions.appendChild(remove);
      }
      labels.append(title, actions);
      slot.appendChild(labels);
      photoSlots.appendChild(slot);
    });
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const image = new Image();
        image.onerror = reject;
        image.onload = () => {
          const maxSide = 1500;
          const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", .84));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function saveEditor() {
    const messages = pageDetails.map((_, index) => $("#messageInput" + index).value.trim());
    state = {
      recipient: $("#recipientInput").value.trim() || defaults.recipient,
      sender: $("#senderInput").value.trim() || defaults.sender,
      anniversary: $("#anniversaryInput").value.trim() || defaults.anniversary,
      messages: messages.map((message, index) => message || defaults.messages[index]),
      photos: state.photos
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      showToast("Your browser storage is full. Remove a photo and try again.");
      return;
    }
    updatePersonalDetails();
    applyPhotoBackgrounds();
    if (!letterScreen.hidden) renderPage(false);
    closeEditor();
    showToast("Saved with love. Your changes are ready.");
  }

  function restoreDefaults() {
    const photoChoice = window.confirm("Restore the original message and remove your saved photos?");
    if (!photoChoice) return;
    state = structuredClone(defaults);
    localStorage.removeItem(STORAGE_KEY);
    openEditor();
    showToast("The original love note is back.");
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
  }

  $("#openLetter").addEventListener("click", openLetter);
  $("#nextPage").addEventListener("click", (event) => {
    event.stopPropagation();
    advance();
  });
  $("#letterCard").addEventListener("click", (event) => {
    if (event.target.closest("button, a, input, textarea, label")) return;
    if (pageIndex < 2) advance();
  });
  $("#letterCard").addEventListener("keydown", (event) => {
    if ((event.key === "Enter" || event.key === " ") && pageIndex < 2) {
      event.preventDefault();
      advance();
    }
  });
  $("#restartExperience").addEventListener("click", restartExperience);
  $("#openEditor").addEventListener("click", openEditor);
  $("#closeEditor").addEventListener("click", closeEditor);
  $("#saveEditor").addEventListener("click", saveEditor);
  $("#resetEditor").addEventListener("click", restoreDefaults);
  editorBackdrop.addEventListener("click", (event) => {
    if (event.target === editorBackdrop) closeEditor();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !editorBackdrop.hidden) closeEditor();
  });

  makeAmbient();
  drawBouquet();
  applyPhotoBackgrounds();
  updatePersonalDetails();
})();
