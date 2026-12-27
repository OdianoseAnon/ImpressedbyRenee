/* ==========================================================================
   Impressed by Renee — content loader, booking calendar, and renderer
   Reads content/site.json and paints the page. Booking requests post to the
   form endpoint (the Cloudflare Worker in worker/, which relays to Renee's
   inbox) and the "Pay now" choice hands off to a Stripe Payment Link or a
   serverless checkout endpoint. No secrets live in this file and no request
   ever leaves through a mail client.
   ========================================================================== */

(function () {
  "use strict";

  var CONTENT_URL = "content/site.json";
  var VERSION = "0.3.0";
  var state = {
    data: null,
    calendar: { year: 0, month: 0, selected: "", time: "" },
    booking: { service: "", sending: false }
  };

  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var WEEK_DAYS = ["S", "M", "T", "W", "T", "F", "S"];
  var MONTH_NAMES = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ];

  /* ---------- small helpers ---------- */

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function mount(name) {
    return document.querySelector('[data-mount="' + name + '"]');
  }

  function setBind(name, value) {
    document.querySelectorAll('[data-bind="' + name + '"]').forEach(function (node) {
      node.textContent = value;
    });
  }

  function safeHref(href) {
    var value = String(href || "").trim();
    if (/^(https?:|sms:|tel:|#)/i.test(value)) return value;
    return "#";
  }

  /* Fills {phone} style tokens so one phone number lives in content/site.json. */
  function fillTokens(text, data) {
    var studio = (data && data.studio) || {};
    return String(text == null ? "" : text)
      .replace(/\{phone\}/g, studio.phoneLabel || "")
      .replace(/\{city\}/g, studio.city || "");
  }

  function pad2(number) {
    return number < 10 ? "0" + number : String(number);
  }

  function prefersReducedMotion() {
    return Boolean(
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  var toastTimer = null;
  function showToast(message, ms) {
    var node = document.getElementById("toast");
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      node.hidden = true;
    }, ms || 5000);
  }

  /* ---------- social icons (inline SVG, no icon-font requests) ---------- */

  var ICONS = {
    instagram:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<circle cx="17.3" cy="6.8" r="1.25" fill="currentColor"/>' +
      "</svg>",
    tiktok:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M13.6 3.2v9.9a3.6 3.6 0 1 1-3.6-3.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M13.6 3.2c.5 2.7 2.4 4.4 5.4 4.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
      "</svg>",
    contact:
      '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<rect x="3" y="5.2" width="18" height="13.6" rx="2.6" fill="none" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M4.2 7.4 12 13l7.8-5.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      "</svg>"
  };

  function socialLinks(studio, modifier) {
    var items = Array.isArray(studio.socials) ? studio.socials : [];
    return items
      .map(function (item) {
        var href = safeHref(item.href);
        var external = /^https?:/i.test(href);
        var label = item.label || item.id || "Social link";
        return (
          '<a class="icon-link' +
          (modifier ? " " + modifier : "") +
          '" href="' +
          esc(href) +
          '" aria-label="' +
          esc(label) +
          '" title="' +
          esc(label) +
          '"' +
          (external ? ' target="_blank" rel="noopener noreferrer"' : "") +
          ">" +
          (ICONS[item.id] || ICONS.contact) +
          "</a>"
        );
      })
      .join("");
  }

  function renderNavSocial(data) {
    var host = mount("navSocial");
    if (!host) return;
    host.innerHTML = socialLinks(data.studio || {}, "");
  }

  /* ---------- media: real photos in, labelled placeholder if missing ---------- */

  function placeholderHtml(label, file) {
    return (
      '<div class="ph" role="img" aria-label="Photo slot: ' +
      esc(label) +
      '">' +
      "<span>Photo slot</span>" +
      "<span>" +
      esc(label) +
      "</span>" +
      '<span class="ph__file">' +
      esc(file) +
      "</span></div>"
    );
  }

  function imgHtml(image, imgClass, label) {
    var src = String(image && image.src ? image.src : "");
    var alt = String(image && image.alt ? image.alt : "");
    return (
      '<img class="' +
      esc(imgClass) +
      '" src="' +
      esc(src) +
      '" alt="' +
      esc(alt) +
      '" loading="lazy" decoding="async" data-ph-label="' +
      esc(label) +
      '" data-ph-file="' +
      esc(src) +
      '">'
    );
  }

  function swapToPlaceholder(img) {
    if (!img || img.dataset.phDone === "true") return;
    img.dataset.phDone = "true";
    var label = img.dataset.phLabel || "Photo";
    var file = img.dataset.phFile || "";
    var frame = img.closest(".photo-card__frame, .tile__frame");
    if (frame) {
      frame.innerHTML = placeholderHtml(label, file);
    } else {
      img.insertAdjacentHTML("beforebegin", placeholderHtml(label, file));
      img.remove();
    }
  }

  function hydrateMedia(root) {
    if (!root) return;
    root.querySelectorAll("img[data-ph-file]").forEach(function (img) {
      img.addEventListener(
        "error",
        function () {
          swapToPlaceholder(img);
        },
        { once: true }
      );
      if (img.complete && img.naturalWidth === 0) swapToPlaceholder(img);
    });
  }

  /* ---------- shared pieces ---------- */

  function ctaMarkup(cta, modifier, isJump) {
    if (!cta || !cta.label) return "";
    return (
      '<a class="' +
      esc(modifier || "btn") +
      '" href="' +
      esc(safeHref(cta.href)) +
      '"' +
      (isJump ? ' data-book-jump data-service="' + esc(cta.service || "") + '"' : "") +
      ">" +
      esc(cta.label) +
      "</a>"
    );
  }

  /* ---------- sticker stars ----------
     Every section carries a light scatter of star stickers. Positions are
     percentages of the section box so the same table works at every width;
     the deco layer is hidden on phones where the copy needs the whole
     column. */

  var STICKERS = {
    hero: [
      { ch: "✦", tone: "accent", size: "2.2rem", top: "12%", left: "2%", rot: "-10deg" },
      { ch: "✧", tone: "rose", size: "1.4rem", top: "5%", left: "43%", rot: "12deg" },
      { ch: "★", tone: "gold", size: "1.4rem", bottom: "10%", left: "5%", rot: "8deg" }
    ],
    about: [
      { ch: "✦", tone: "accent", size: "1.9rem", top: "8%", right: "2%", rot: "-8deg" },
      { ch: "✧", tone: "rose", size: "1.5rem", bottom: "12%", left: "2%", rot: "14deg" },
      { ch: "★", tone: "gold", size: "1.3rem", top: "14%", left: "3%", rot: "-12deg" }
    ],
    services: [
      { ch: "✶", tone: "gold", size: "1.6rem", top: "30%", left: "2%", rot: "12deg" },
      { ch: "✧", tone: "rose", size: "1.5rem", bottom: "8%", right: "8%", rot: "-14deg" },
      { ch: "★", tone: "accent", size: "1.3rem", bottom: "18%", left: "4%", rot: "8deg" }
    ],
    gallery: [
      { ch: "✦", tone: "rose", size: "1.8rem", top: "4%", right: "3%", rot: "-10deg" },
      { ch: "✧", tone: "gold", size: "1.4rem", top: "9%", left: "4%", rot: "12deg" },
      { ch: "★", tone: "accent", size: "1.5rem", bottom: "6%", left: "2%", rot: "6deg" }
    ],
    contact: [
      { ch: "✦", tone: "accent", size: "2rem", top: "6%", left: "3%", rot: "-10deg" },
      { ch: "✧", tone: "gold", size: "1.5rem", top: "14%", right: "3%", rot: "12deg" },
      { ch: "★", tone: "accent", size: "1.4rem", bottom: "5%", right: "5%", rot: "8deg" }
    ]
  };

  function stickerHtml(key) {
    var items = STICKERS[key] || [];
    if (!items.length) return "";
    var marks = items.map(function (item) {
      var style = [];
      ["top", "right", "bottom", "left"].forEach(function (edge) {
        if (item[edge]) style.push(edge + ":" + item[edge]);
      });
      style.push("font-size:" + (item.size || "1.5rem"));
      style.push("--rot:" + (item.rot || "0deg"));
      return (
        '<span class="trinket trinket--' +
        esc(item.tone || "accent") +
        '" aria-hidden="true" style="' +
        esc(style.join(";")) +
        '">' +
        item.ch +
        "</span>"
      );
    });
    return '<div class="deco" aria-hidden="true">' + marks.join("") + "</div>";
  }

  function sectionHead(block, headingId, trinket) {
    var eyebrow = block.eyebrow ? '<p class="eyebrow">' + esc(block.eyebrow) + "</p>" : "";
    var title = block.heading
      ? '<h2 class="section-head__title" id="' +
        esc(headingId) +
        '">' +
        esc(block.heading) +
        (trinket ? '<span class="head-star" aria-hidden="true">' + trinket + "</span>" : "") +
        "</h2>"
      : "";
    var noteText = block.note || block.intro || "";
    var note = noteText ? '<p class="section-head__note">' + esc(noteText) + "</p>" : "";
    return '<div class="section-head">' + eyebrow + title + note + "</div>";
  }

  /* ---------- renderers ---------- */

  function renderHero(data) {
    var hero = data.hero || {};
    var host = mount("hero");
    if (!host) return;

    host.innerHTML =
      stickerHtml("hero") +
      '<div class="hero__grid">' +
      '<div class="hero__copy">' +
      '<h1 class="hero__headline" id="hero-heading">' +
      esc(hero.headline) +
      "</h1>" +
      (hero.location ? '<p class="hero__location">' + esc(hero.location) + "</p>" : "") +
      '<div class="hero__actions">' +
      ctaMarkup(hero.cta, "btn btn--primary btn--jump", true) +
      "</div>" +
      "</div>" +
      '<figure class="photo-card">' +
      '<div class="photo-card__frame">' +
      imgHtml(hero.image, "photo-card__img", "Hero photo") +
      "</div>" +
      '<figcaption class="photo-card__caption">' +
      esc(hero.image && hero.image.caption) +
      "</figcaption>" +
      "</figure>" +
      "</div>";

    hydrateMedia(host);
  }

  function renderAbout(data) {
    var about = data.about || {};
    var host = mount("about");
    if (!host) return;

    var paragraphs = (about.paragraphs || [])
      .map(function (text) {
        return "<p>" + esc(text) + "</p>";
      })
      .join("");

    host.innerHTML =
      stickerHtml("about") +
      '<div class="about__grid">' +
      '<div class="about__media">' +
      '<figure class="photo-card photo-card--about">' +
      '<div class="photo-card__frame">' +
      imgHtml(about.image, "photo-card__img", "Chair of the Week") +
      "</div>" +
      '<figcaption class="photo-card__caption">' +
      esc(about.image && about.image.caption) +
      "</figcaption>" +
      "</figure>" +
      (about.cta
        ? '<div class="photo-card__action">' + ctaMarkup(about.cta, "btn", true) + "</div>"
        : "") +
      "</div>" +
      '<div class="about__copy">' +
      (about.eyebrow ? '<p class="eyebrow">' + esc(about.eyebrow) + "</p>" : "") +
      '<h2 class="about__title" id="about-heading">' +
      esc(about.heading) +
      "</h2>" +
      '<div class="about__paragraphs">' +
      paragraphs +
      "</div>" +
      "</div>" +
      "</div>";

    hydrateMedia(host);
  }

  /* ---------- service keys ----------
     services.items[].id is the canonical key for a set: the index cards pass it
     through data-service, the "Choose your set" <option value> is built from the
     same list so the two can never drift, and booking.serviceAliases lets a
     shared link (#booking?set=gel-x) use a shorthand. */

  function slug(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function serviceItems() {
    return (state.data && state.data.services && state.data.services.items) || [];
  }

  function serviceByKey(key) {
    var items = serviceItems();
    for (var i = 0; i < items.length; i += 1) {
      if (items[i].id === key) return items[i];
    }
    return null;
  }

  /** Accepts an id, a booking.serviceAliases shorthand, or the set name. */
  function resolveServiceKey(raw) {
    var wanted = slug(raw);
    if (!wanted) return "";
    var items = serviceItems();
    var aliases = (state.data && state.data.booking && state.data.booking.serviceAliases) || {};
    var candidates = [wanted, slug(aliases[wanted] || "")];
    for (var c = 0; c < candidates.length; c += 1) {
      if (!candidates[c]) continue;
      for (var i = 0; i < items.length; i += 1) {
        if (slug(items[i].id) === candidates[c] || slug(items[i].name) === candidates[c]) {
          return items[i].id;
        }
      }
    }
    return "";
  }

  function updateSetLabel() {
    var node = document.getElementById("bookSetLabel");
    if (!node) return;
    var picked = serviceByKey(state.booking.service);
    node.textContent = picked
      ? "Chosen: " + picked.name + " — " + picked.price
      : "No set chosen yet.";
  }

  function markSelectedCard() {
    document.querySelectorAll(".set-card").forEach(function (card) {
      var on = Boolean(state.booking.service) && card.getAttribute("data-set") === state.booking.service;
      card.classList.toggle("is-picked", on);
    });
  }

  /**
   * The one place that records the chosen set. A card click, the "Book this set"
   * button, a shared #booking?set= link, and the dropdown itself all land here;
   * manual picks pass { syncSelect: false } so the user's own edit is never
   * rewritten.
   */
  function setSelectedService(rawKey, options) {
    var key = rawKey ? resolveServiceKey(rawKey) : "";
    if (rawKey && !key) return state.booking.service;
    state.booking.service = key;

    if (!options || options.syncSelect !== false) {
      var select = document.getElementById("bookService");
      if (select) {
        var known = false;
        for (var i = 0; i < select.options.length; i += 1) {
          if (select.options[i].value === key) known = true;
        }
        select.value = known ? key : "";
      }
    }

    updateSetLabel();
    markSelectedCard();
    return key;
  }

  function renderServices(data) {
    var services = data.services || {};
    var host = mount("services");
    if (!host) return;

    var cards = (services.items || [])
      .map(function (item, index) {
        var number = pad2(index + 1);
        return (
          '<li class="set-card" data-set="' +
          esc(item.id) +
          '">' +
          '<button type="button" class="set-card__hit" data-book-jump data-service="' +
          esc(item.id) +
          '" aria-label="Book ' +
          esc(item.name) +
          ", " +
          esc(item.price) +
          '">' +
          '<span class="set-card__no" aria-hidden="true">' +
          number +
          "</span>" +
          '<span class="set-card__name">' +
          esc(item.name) +
          "</span>" +
          '<span class="set-card__price">' +
          esc(item.price) +
          "</span>" +
          "</button>" +
          "</li>"
        );
      })
      .join("");

    host.innerHTML =
      stickerHtml("services") +
      sectionHead(services, "services-heading", "✦") +
      '<ul class="set-grid">' +
      cards +
      "</ul>";
  }

  function renderGallery(data) {
    var gallery = data.gallery || {};
    var host = mount("gallery");
    if (!host) return;

    var tiles = (gallery.items || [])
      .map(function (item, index) {
        var number = pad2(index + 1);
        var tags = (item.tags || [])
          .map(function (tag) {
            return '<span class="tag">' + esc(tag) + "</span>";
          })
          .join("");

        return (
          '<figure class="tile" data-index="' +
          number +
          '">' +
          '<div class="tile__frame">' +
          imgHtml(item, "tile__img", "Gallery photo " + number) +
          "</div>" +
          '<figcaption class="tile__caption">' +
          esc(item.caption) +
          "</figcaption>" +
          (tags ? '<div class="tile__tags">' + tags + "</div>" : "") +
          "</figure>"
        );
      })
      .join("");

    host.innerHTML =
      stickerHtml("gallery") +
      sectionHead(gallery, "gallery-heading", "✦") +
      '<div class="gallery-grid">' +
      tiles +
      "</div>";

    hydrateMedia(host);
  }

  function renderBooking(data) {
    var booking = data.booking || {};
    var studio = data.studio || {};
    var payment = data.payment || {};
    var services = (data.services && data.services.items) || [];
    var host = mount("booking");
    if (!host) return;

    var options = services
      .map(function (item) {
        return (
          '<option value="' +
          esc(item.id) +
          '">' +
          esc(item.name) +
          " — " +
          esc(item.price) +
          "</option>"
        );
      })
      .join("");

    var channels = (booking.channels || [])
      .map(function (channel) {
        return (
          '<li class="contact-list__item"><a href="' +
          esc(safeHref(channel.href)) +
          '"><span class="contact-list__label">' +
          esc(channel.label) +
          '</span><span class="contact-list__value">' +
          esc(channel.value) +
          "</span></a></li>"
        );
      })
      .join("");

    var hours = (studio.hours || [])
      .map(function (entry) {
        return (
          '<div class="hours__row"><dt>' +
          esc(entry.day) +
          "</dt><dd>" +
          esc(entry.time) +
          "</dd></div>"
        );
      })
      .join("");

    host.innerHTML =
      stickerHtml("contact") +
      sectionHead(booking, "booking-heading", "★") +
      '<div class="contact__grid">' +
      '<form class="book-panel" id="bookPanel" novalidate tabindex="-1">' +
      '<fieldset class="book-step">' +
      '<legend class="book-step__legend"><span class="book-step__num" aria-hidden="true">01</span>Pick a day</legend>' +
      '<div class="cal" id="bookCalendar"></div>' +
      '<p class="booking-date" id="bookDateLabel" aria-live="polite">No day chosen yet.</p>' +
      "</fieldset>" +
      '<fieldset class="book-step">' +
      '<legend class="book-step__legend"><span class="book-step__num" aria-hidden="true">02</span>Pick a time</legend>' +
      '<div class="slot-grid" id="bookSlots" role="group" aria-label="Open appointment times"></div>' +
      "</fieldset>" +
      '<fieldset class="book-step">' +
      '<legend class="book-step__legend"><span class="book-step__num" aria-hidden="true">03</span>Choose your set</legend>' +
      '<div class="field">' +
      '<label class="field__label" for="bookService">Nail set</label>' +
      '<select class="field__control" id="bookService" name="service" required>' +
      '<option value="">Choose a set…</option>' +
      options +
      "</select>" +
      "</div>" +
      '<p class="booking-date" id="bookSetLabel" aria-live="polite">No set chosen yet.</p>' +
      "</fieldset>" +
      '<fieldset class="book-step">' +
      '<legend class="book-step__legend"><span class="book-step__num" aria-hidden="true">04</span>Your details</legend>' +
      '<div class="field-row">' +
      '<div class="field"><label class="field__label" for="bookName">Name</label>' +
      '<input class="field__control" id="bookName" name="name" type="text" autocomplete="name" required></div>' +
      '<div class="field"><label class="field__label" for="bookContact">Phone or email</label>' +
      '<input class="field__control" id="bookContact" name="contact" type="text" autocomplete="email" required></div>' +
      "</div>" +
      '<div class="field"><label class="field__label" for="bookNotes">Tech notes</label>' +
      '<textarea class="field__control" id="bookNotes" name="notes" rows="4" placeholder="Inspo, length, colours, anything Renee should know."></textarea></div>' +
      "</fieldset>" +
      '<fieldset class="book-step">' +
      '<legend class="book-step__legend"><span class="book-step__num" aria-hidden="true">05</span>Payment</legend>' +
      '<div class="pay-choice">' +
      '<label class="pay-choice__option"><input type="radio" name="paymode" value="arrival" checked>' +
      "<span>" +
      esc(payment.payArrivalLabel || "Pay on arrival") +
      "</span></label>" +
      (payment.enabled
        ? '<label class="pay-choice__option"><input type="radio" name="paymode" value="now">' +
          "<span>" +
          esc(payment.payNowLabel || "Pay now with Stripe") +
          "</span></label>"
        : "") +
      "</div>" +
      "</fieldset>" +
      '<p class="hp" aria-hidden="true"><label for="bookCompany">Company</label>' +
      '<input id="bookCompany" name="company" type="text" tabindex="-1" autocomplete="off"></p>' +
      '<p class="form-error" id="bookError" role="alert" tabindex="-1" hidden></p>' +
      '<div class="book-panel__actions">' +
      '<button class="btn btn--primary" type="submit" id="bookSubmit">' +
      esc(booking.submitLabel || "Send booking request") +
      "</button>" +
      "</div>" +
      '<p class="form-status" id="bookStatus" role="status" aria-live="polite"></p>' +
      "</form>" +
      '<aside class="contact-card" aria-label="Contact the studio">' +
      '<span class="contact-card__stamp">By appointment</span>' +
      '<h3 class="contact-card__title">' +
      esc(studio.name) +
      "</h3>" +
      '<ul class="contact-list">' +
      channels +
      "</ul>" +
      (hours ? '<dl class="hours">' + hours + "</dl>" : "") +
      (studio.responseNote
        ? '<p class="contact-card__note">' + esc(studio.responseNote) + "</p>"
        : "") +
      "</aside>" +
      "</div>";

    initCalendar();
    wireBookingForm(host);
    setSelectedService(state.booking.service);
  }

  /* ---------- calendar ---------- */

  function dateKey(year, month, day) {
    return year + "-" + pad2(month + 1) + "-" + pad2(day);
  }

  function prettyDate(key) {
    if (!key) return "";
    var parts = String(key).split("-");
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return (
      DAY_NAMES[date.getDay()] +
      ", " +
      MONTH_NAMES[date.getMonth()] +
      " " +
      date.getDate() +
      ", " +
      date.getFullYear()
    );
  }

  function updateDateLabel() {
    var node = document.getElementById("bookDateLabel");
    if (!node) return;
    node.textContent = state.calendar.selected
      ? "Chosen: " +
        prettyDate(state.calendar.selected) +
        (state.calendar.time ? " at " + state.calendar.time : "")
      : "No day chosen yet — tap an open date above.";
  }

  function initCalendar() {
    var today = new Date();
    state.calendar.year = today.getFullYear();
    state.calendar.month = today.getMonth();
    state.calendar.selected = "";
    state.calendar.time = "";
    renderCalendar();
    renderSlots();
    updateDateLabel();
  }

  function renderCalendar() {
    var cal = document.getElementById("bookCalendar");
    if (!cal) return;

    var data = state.data || {};
    var booking = data.booking || {};
    var closed = (booking.closedWeekdays || []).map(Number);
    var ahead = Number(booking.monthsAhead) || 6;
    var st = state.calendar;
    var today = new Date();
    var todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate());
    var first = new Date(st.year, st.month, 1);
    var daysInMonth = new Date(st.year, st.month + 1, 0).getDate();
    var startPad = first.getDay();
    var maxMonth = new Date(today.getFullYear(), today.getMonth() + ahead, 1);
    var atMin = st.year === today.getFullYear() && st.month === today.getMonth();
    var atMax =
      st.year > maxMonth.getFullYear() ||
      (st.year === maxMonth.getFullYear() && st.month >= maxMonth.getMonth());

    var cells = "";
    for (var p = 0; p < startPad; p++) {
      cells += '<span class="cal__pad" aria-hidden="true"></span>';
    }
    for (var day = 1; day <= daysInMonth; day++) {
      var date = new Date(st.year, st.month, day);
      var key = dateKey(st.year, st.month, day);
      var isPast = key < todayKey;
      var isClosed = closed.indexOf(date.getDay()) !== -1;
      var disabled = isPast || isClosed;
      var selected = st.selected === key;
      var label =
        DAY_NAMES[date.getDay()] + ", " + MONTH_NAMES[st.month] + " " + day + ", " + st.year;
      if (isClosed) label += " — studio closed";
      if (isPast) label += " — past";
      cells +=
        '<button type="button" class="cal__day' +
        (selected ? " is-selected" : "") +
        (key === todayKey ? " is-today" : "") +
        '" data-date="' +
        key +
        '"' +
        (disabled ? " disabled" : "") +
        ' aria-pressed="' +
        (selected ? "true" : "false") +
        '" aria-label="' +
        esc(label) +
        '">' +
        day +
        "</button>";
    }

    cal.innerHTML =
      '<div class="cal__head">' +
      '<button type="button" class="cal__nav" data-cal-nav="-1" aria-label="Previous month"' +
      (atMin ? " disabled" : "") +
      ">‹</button>" +
      '<span class="cal__month">' +
      esc(MONTH_NAMES[st.month] + " " + st.year) +
      "</span>" +
      '<button type="button" class="cal__nav" data-cal-nav="1" aria-label="Next month"' +
      (atMax ? " disabled" : "") +
      ">›</button>" +
      "</div>" +
      '<div class="cal__weekdays" aria-hidden="true">' +
      WEEK_DAYS.map(function (letter) {
        return "<span>" + letter + "</span>";
      }).join("") +
      "</div>" +
      '<div class="cal__grid">' +
      cells +
      "</div>";

    cal.querySelectorAll("[data-cal-nav]").forEach(function (button) {
      button.addEventListener("click", function () {
        var step = Number(button.getAttribute("data-cal-nav"));
        var next = new Date(st.year, st.month + step, 1);
        st.year = next.getFullYear();
        st.month = next.getMonth();
        renderCalendar();
        var again = cal.querySelector('[data-cal-nav="' + step + '"]');
        if (again && !again.disabled) again.focus();
      });
    });

    cal.querySelectorAll(".cal__day:not([disabled])").forEach(function (button) {
      button.addEventListener("click", function () {
        st.selected = button.getAttribute("data-date");
        st.time = "";
        renderCalendar();
        renderSlots();
        updateDateLabel();
        var chosen = cal.querySelector('.cal__day[data-date="' + st.selected + '"]');
        if (chosen) chosen.focus();
      });
    });
  }

  /* ---------- time slots (12-hour, built from studio.hours) ---------- */

  function parseClock(label) {
    var match = /^(\d{1,2})(?::(\d{2}))?\s*([AP])\.?M\.?$/i.exec(String(label || "").trim());
    if (!match) return null;
    var hour = Number(match[1]) % 12;
    if (match[3].toUpperCase() === "P") hour += 12;
    return hour * 60 + Number(match[2] || 0);
  }

  function formatClock(minutes) {
    var safe = ((Math.round(minutes) % 1440) + 1440) % 1440;
    var hour24 = Math.floor(safe / 60);
    var mins = safe % 60;
    var suffix = hour24 >= 12 ? "PM" : "AM";
    var hour = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return hour + (mins ? ":" + pad2(mins) : "") + " " + suffix;
  }

  function hoursRowFor(weekday) {
    var rows = (state.data && state.data.studio && state.data.studio.hours) || [];
    for (var i = 0; i < rows.length; i++) {
      if (Array.isArray(rows[i].weekdays) && rows[i].weekdays.indexOf(weekday) !== -1) {
        return rows[i];
      }
    }
    return null;
  }

  function weekdayOf(key) {
    var parts = String(key || "").split("-");
    if (parts.length !== 3) return -1;
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getDay();
  }

  /**
   * Start times for a YYYY-MM-DD key. Each slot is `booking.slotMinutes` long
   * and the last one has to finish by the closing time in studio.hours.
   */
  function slotsForDate(key) {
    if (!key) return [];
    var row = hoursRowFor(weekdayOf(key));
    if (!row || row.closed) return [];
    var open = parseClock(row.open);
    var close = parseClock(row.close);
    var step = Number(state.data && state.data.booking && state.data.booking.slotMinutes) || 60;
    if (open === null || close === null || close <= open || step <= 0) return [];
    var slots = [];
    for (var clock = open; clock + step <= close; clock += step) slots.push(formatClock(clock));
    return slots;
  }

  function renderSlots() {
    var host = document.getElementById("bookSlots");
    if (!host) return;
    var key = state.calendar.selected;
    if (!key) {
      host.innerHTML = '<p class="slot-hint">Pick a day first, then choose a time.</p>';
      return;
    }
    var slots = slotsForDate(key);
    if (!slots.length) {
      host.innerHTML = '<p class="slot-hint">No open times that day — try another date.</p>';
      return;
    }
    host.innerHTML = slots
      .map(function (slot) {
        var active = state.calendar.time === slot;
        return (
          '<button type="button" class="slot' +
          (active ? " is-picked" : "") +
          '" data-slot="' +
          esc(slot) +
          '" aria-pressed="' +
          (active ? "true" : "false") +
          '">' +
          esc(slot) +
          "</button>"
        );
      })
      .join("");

    host.querySelectorAll(".slot").forEach(function (button) {
      button.addEventListener("click", function () {
        state.calendar.time = button.getAttribute("data-slot");
        renderSlots();
        updateDateLabel();
        var again = host.querySelector('.slot[data-slot="' + state.calendar.time + '"]');
        if (again) again.focus();
      });
    });
  }

  /* ---------- booking form ---------- */

  function wireBookingForm(host) {
    var form = host.querySelector("#bookPanel");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      handleBookingSubmit(form);
    });
    var select = form.querySelector("#bookService");
    if (select) {
      select.addEventListener("change", function () {
        /* A manual pick becomes the selected set; the dropdown itself is not rewritten. */
        setSelectedService(select.value, { syncSelect: false });
      });
    }
  }

  function setStatus(form, message) {
    var node = form.querySelector("#bookStatus");
    if (node) node.textContent = message || "";
  }

  /**
   * Locks the send button while a request is in flight: a double click or a
   * second Enter posts once, and the button reads "Sending…" until the relay
   * answers. The label comes back from booking.submitLabel, so the text still
   * lives in content/site.json.
   */
  function setSending(form, sending) {
    var button = form.querySelector("#bookSubmit");
    form.setAttribute("aria-busy", sending ? "true" : "false");
    if (!button) return;
    button.disabled = Boolean(sending);
    button.textContent = sending
      ? "Sending…"
      : (state.data && state.data.booking && state.data.booking.submitLabel) ||
        "Send booking request";
  }

  function focusField(field) {
    if (!field) return;
    var target = field;
    if (typeof field.focus !== "function" || field.tabIndex < 0) {
      var child =
        field.querySelector && field.querySelector("button:not([disabled]), input, select, textarea");
      target = child || field;
    }
    if (typeof target.focus === "function") target.focus();
  }

  function showFormError(form, message, field) {
    var node = form.querySelector("#bookError");
    if (node) {
      node.textContent = message;
      node.hidden = false;
    }
    if (field && field.setAttribute) field.setAttribute("aria-invalid", "true");
    /* A relay failure has no single field to blame, so the alert itself takes focus. */
    focusField(field || node);
    showToast(message);
  }

  function clearFormError(form) {
    var node = form.querySelector("#bookError");
    if (node) {
      node.textContent = "";
      node.hidden = true;
    }
    form.querySelectorAll('[aria-invalid="true"]').forEach(function (marked) {
      marked.removeAttribute("aria-invalid");
    });
  }

  function handleBookingSubmit(form) {
    if (state.booking.sending) return;

    var data = state.data || {};
    var items = (data.services && data.services.items) || [];
    var serviceSelect = form.querySelector("#bookService");
    var nameInput = form.querySelector("#bookName");
    var contactInput = form.querySelector("#bookContact");
    var notesInput = form.querySelector("#bookNotes");
    var companyInput = form.querySelector("#bookCompany");
    var payRadio = form.querySelector('input[name="paymode"]:checked');
    var payMode = payRadio ? payRadio.value : "arrival";

    clearFormError(form);
    setStatus(form, "");

    var service = null;
    items.forEach(function (item) {
      if (item.id === serviceSelect.value) service = item;
    });

    if (!state.calendar.selected) {
      showFormError(form, "Pick a day for your appointment.", form.querySelector("#bookCalendar"));
      return;
    }
    if (!state.calendar.time) {
      showFormError(form, "Pick a time for your appointment.", form.querySelector("#bookSlots"));
      return;
    }
    if (!service) {
      showFormError(form, "Choose the nail set you want.", serviceSelect);
      return;
    }
    if (!nameInput.value.trim()) {
      showFormError(form, "Add your name so Renee knows who is booking.", nameInput);
      return;
    }
    if (!contactInput.value.trim()) {
      showFormError(form, "Add a phone number or email so Renee can reply.", contactInput);
      return;
    }

    var whenLabel = prettyDate(state.calendar.selected) + " at " + state.calendar.time;
    var payload = {
      studio: data.studio && data.studio.name ? data.studio.name : "Impressed by Renee",
      name: nameInput.value.trim(),
      contact: contactInput.value.trim(),
      date: state.calendar.selected,
      dateLabel: prettyDate(state.calendar.selected),
      time: state.calendar.time,
      whenLabel: whenLabel,
      serviceId: service.id,
      serviceName: service.name,
      servicePrice: service.price,
      deposit: Number(service.deposit) || 0,
      notes: notesInput.value.trim(),
      payMode: payMode,
      paymentLabel:
        payMode === "now"
          ? (data.payment && data.payment.payNowLabel) || "Pay now with Stripe"
          : (data.payment && data.payment.payArrivalLabel) || "Pay on arrival",
      company: companyInput ? companyInput.value.trim() : "",
      submittedAt: new Date().toISOString()
    };

    state.booking.sending = true;
    setSending(form, true);
    setStatus(form, "Sending your request…");

    dispatchBooking(payload)
      .then(function () {
        state.booking.sending = false;
        setSending(form, false);
        setStatus(
          form,
          fillTokens(
            (data.booking && data.booking.sentMessage) ||
              "Request sent. Renee will reply with a confirmation.",
            data
          )
        );
        showToast("Booking request sent for " + payload.serviceName + " at " + payload.time + ".");
        /*
         * Pay Now is a separate handoff that starts only after the relay has the
         * booking: closing or cancelling Stripe, or a checkout that fails to open,
         * can never drop the email Renee books from. openCheckout reports its own
         * failures as a toast and never rejects into this chain.
         */
        if (payload.payMode === "now") {
          openCheckout({
            serviceId: payload.serviceId,
            serviceName: payload.serviceName,
            amount: payload.deposit,
            currency: (data.payment && data.payment.currency) || "USD",
            studio: payload.studio,
            date: payload.date,
            time: payload.time,
            name: payload.name,
            contact: payload.contact
          });
        }
      })
      .catch(function (error) {
        state.booking.sending = false;
        setSending(form, false);
        setStatus(form, "");
        var notConnected = error && error.code === "not-connected";
        var fallbackText = notConnected
          ? (data.booking && data.booking.notConnectedMessage) ||
            "Online booking is not switched on yet — text {phone} and Renee will get you on the books."
          : (data.booking && data.booking.errorMessage) ||
            "The request could not be sent. Text {phone} and Renee will get you on the books.";
        showFormError(form, fillTokens(fallbackText, data));
      });
  }

  /* ---------- dispatch + checkout ---------- */

  function bookingEndpoint() {
    var booking = (state.data && state.data.booking) || {};
    var endpoint = String(booking.formEndpoint || "").trim();
    return /^https?:\/\//i.test(endpoint) ? endpoint : "";
  }

  /**
   * Sends the booking request in the background to booking.formEndpoint (the
   * Worker in worker/ relays it to the studio inbox). Nothing here ever opens
   * a mail client: an unconfigured endpoint rejects with code "not-connected"
   * so the form can point the visitor at text or phone instead.
   */
  function dispatchBooking(payload) {
    var endpoint = bookingEndpoint();
    if (!endpoint) {
      var missing = new Error("booking endpoint is not configured");
      missing.code = "not-connected";
      return Promise.reject(missing);
    }

    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller
      ? window.setTimeout(function () {
          controller.abort();
        }, 15000)
      : null;

    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    }).then(
      function (response) {
        if (timer) window.clearTimeout(timer);
        if (!response.ok) {
          var failed = new Error("HTTP " + response.status);
          failed.code = "rejected";
          throw failed;
        }
        return { mode: "endpoint", status: response.status };
      },
      function (error) {
        if (timer) window.clearTimeout(timer);
        var offline = new Error(error && error.message ? error.message : "network error");
        offline.code = "network";
        throw offline;
      }
    );
  }

  /**
   * Starts "Pay now". Two zero-secret routes work on static hosting:
   *   - payment.checkoutEndpoint: POST the request and answer { url }. Use a
   *     tiny serverless function (for example a Cloudflare Worker) that creates
   *     a Stripe Checkout Session with the secret key kept server-side.
   *   - payment.links: a per-service Stripe Payment Link (or links._default).
   * A Stripe secret key never belongs in this file or in content/site.json.
   */
  function openCheckout(payload) {
    var payment = (state.data && state.data.payment) || {};
    var request = payload || {};

    if (!payment.enabled) {
      showToast("Online payment is not switched on yet.");
      return Promise.resolve(false);
    }

    var endpoint = String(payment.checkoutEndpoint || "").trim();
    if (endpoint) {
      return fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          serviceId: request.serviceId || "",
          serviceName: request.serviceName || "",
          amount: Number(request.amount) || 0,
          currency: request.currency || payment.currency || "USD",
          studio: request.studio || "",
          date: request.date || "",
          name: request.name || "",
          contact: request.contact || ""
        })
      })
        .then(function (response) {
          if (!response.ok) {
            throw new Error("Checkout request failed with HTTP " + response.status);
          }
          return response.json();
        })
        .then(function (session) {
          if (!session || !session.url) {
            throw new Error("Checkout response did not include a redirect url");
          }
          window.location.assign(session.url);
          return true;
        })
        .catch(function (error) {
          showToast("Could not start checkout: " + error.message);
          return false;
        });
    }

    var links = payment.links || {};
    var url = String(links[request.serviceId] || links._default || "").trim();
    if (!/^https:\/\//i.test(url)) {
      showToast(
        "No payment link is set for that set yet — Renee will send one with your confirmation."
      );
      return Promise.resolve(false);
    }
    window.location.assign(url);
    return Promise.resolve(true);
  }

  /* ---------- "Book this set" jump ---------- */

  /** #booking is the inner wrap of the contact section; #contact stays the fallback. */
  function bookingAnchor() {
    return document.getElementById("booking") || document.getElementById("contact");
  }

  /**
   * scrollToBooking lands the booking wrap under the sticky masthead. Immediate
   * movement is used on first load (like a native anchor) and whenever
   * prefers-reduced-motion is set; returns false when no motion is played, so the
   * one-shot punch and the delayed focus stay in step.
   */
  function scrollToBooking(immediate) {
    var anchor = bookingAnchor();
    if (!anchor) return false;

    if (immediate || prefersReducedMotion()) {
      /* The stylesheet sets smooth scrolling, so switch it off for this one jump. */
      var root = document.documentElement;
      var previous = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      anchor.scrollIntoView({ block: "start" });
      root.style.scrollBehavior = previous;
      return false;
    }

    anchor.scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  }

  function safeDecode(value) {
    try {
      return decodeURIComponent(value);
    } catch (error) {
      return String(value || "");
    }
  }

  /** Keeps the chosen set in the address bar so the link can be shared or reloaded. */
  function writeBookingHash(key) {
    if (!key) return;
    var hash = "#booking?set=" + encodeURIComponent(key);
    if (window.location.hash === hash) return;
    try {
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", hash);
      }
    } catch (error) {
      /* file:// and sandboxed previews can refuse history writes; the jump still works. */
    }
  }

  /** Reads a shared link such as #booking?set=gel-x (alias) or #booking?set=acrylic-full-set. */
  function parseBookingHash(hash) {
    var raw = String(hash || "").replace(/^#/, "");
    if (!raw) return null;
    var parts = raw.split("?");
    var target = slug(parts.shift());
    if (target !== "booking" && target !== "contact") return null;

    var wanted = "";
    parts.join("?").split("&").forEach(function (pair) {
      if (!pair) return;
      var bits = pair.split("=");
      var name = safeDecode(bits.shift() || "").toLowerCase();
      if (name === "set" || name === "service") {
        wanted = safeDecode(bits.join("=") || "");
      }
    });

    return { target: target, service: resolveServiceKey(wanted) };
  }

  /**
   * Applies an incoming hash: a plain #contact keeps its native behaviour, while
   * #booking and #booking?set=<key> preselect the set and scroll to the form.
   * The first call (page load) lands like a native anchor; later hash changes
   * scroll the way a click does.
   */
  function applyBookingHash(hash, options) {
    var parsed = parseBookingHash(hash);
    if (!parsed) return false;
    if (!parsed.service && parsed.target !== "booking") return false;
    if (parsed.service) setSelectedService(parsed.service);
    if (!bookingAnchor()) return false;
    scrollToBooking(Boolean(options && options.immediate));
    return true;
  }

  function wireHashState() {
    window.addEventListener("hashchange", function () {
      applyBookingHash(window.location.hash);
    });
  }

  /**
   * Service cards, the About "Book this set" button, and #booking?set= links all
   * arrive here: record the set, sync the dropdown, scroll to #booking (auto
   * movement under prefers-reduced-motion), then hand focus to the form.
   */
  function bookJump(serviceId) {
    var panel = document.getElementById("bookPanel");
    if (!bookingAnchor()) return;

    var key = serviceId ? setSelectedService(serviceId) : "";
    if (key) writeBookingHash(key);

    var smooth = scrollToBooking();

    if (panel && smooth) {
      panel.classList.remove("is-punching");
      void panel.offsetWidth;
      panel.classList.add("is-punching");
      window.setTimeout(function () {
        panel.classList.remove("is-punching");
      }, 900);
    }

    if (panel) {
      window.setTimeout(
        function () {
          if (typeof panel.focus === "function") panel.focus({ preventScroll: true });
        },
        smooth ? 480 : 0
      );
    }
  }

  function wireJumps() {
    document.addEventListener("click", function (event) {
      var trigger =
        event.target && event.target.closest ? event.target.closest("[data-book-jump]") : null;
      if (!trigger) return;
      event.preventDefault();
      bookJump(trigger.getAttribute("data-service") || "");
    });
  }

  window.IBR = {
    version: VERSION,
    get content() {
      return state.data;
    },
    get selectedService() {
      return state.booking.service;
    },
    isPaymentEnabled: function () {
      return Boolean(state.data && state.data.payment && state.data.payment.enabled);
    },
    openCheckout: openCheckout,
    selectService: setSelectedService,
    resolveServiceKey: resolveServiceKey,
    bookJump: bookJump,
    slotsForDate: slotsForDate,
    dispatchBooking: dispatchBooking
  };

  /* ---------- footer ---------- */

  function renderFooter(data) {
    var footer = data.footer || {};
    var studio = data.studio || {};
    var meta = data.meta || {};
    var host = mount("footer");
    if (!host) return;

    var links = [
      { label: "Intro", href: "#top" },
      { label: "About Me", href: "#about" },
      { label: "Services", href: "#services" },
      { label: "Gallery", href: "#gallery" },
      { label: "Contact Us", href: "#contact" }
    ]
      .map(function (link) {
        return '<a href="' + esc(safeHref(link.href)) + '">' + esc(link.label) + "</a>";
      })
      .join("");

    host.innerHTML =
      '<div class="footer__inner">' +
      '<div class="footer__top">' +
      '<span class="footer__name">' +
      esc(studio.name) +
      "</span>" +
      '<nav class="footer__links" aria-label="Site links">' +
      links +
      "</nav>" +
      '<div class="footer__social">' +
      socialLinks(studio, "icon-link--sm") +
      "</div>" +
      "</div>" +
      '<p class="footer__note">' +
      esc(footer.note) +
      "</p>" +
      '<p class="footer__meta">' +
      "<span>" +
      esc(studio.city) +
      "</span>" +
      (meta.updated ? "<span>Prices updated " + esc(meta.updated) + "</span>" : "") +
      (footer.credit ? "<span>" + esc(footer.credit) + "</span>" : "") +
      "</p>" +
      "</div>";
  }

  /* ---------- load, error state, boot ---------- */

  function loadContent() {
    return fetch(CONTENT_URL, { cache: "no-cache" }).then(function (response) {
      if (!response.ok) {
        throw new Error(CONTENT_URL + " returned HTTP " + response.status);
      }
      return response.json();
    });
  }

  function renderLoadError(error) {
    var host = mount("hero");
    if (!host) return;
    var hint =
      window.location.protocol === "file:"
        ? "Open this site through a local static server (for example: python -m http.server 5173) so the browser is allowed to read content/site.json."
        : "Check that content/site.json exists and contains valid JSON.";
    host.innerHTML =
      '<div class="load-error">' +
      "<strong>Studio content could not be loaded.</strong><br>" +
      esc(error && error.message ? error.message : "Unknown error") +
      "<br>" +
      esc(hint) +
      "</div>";
  }

  function renderAll(data) {
    var studio = data.studio || {};
    var meta = data.meta || {};

    if (meta.title) document.title = meta.title;
    var description = document.getElementById("metaDescription");
    if (description && meta.description) description.setAttribute("content", meta.description);

    setBind("initial", studio.initial || "R");
    setBind("studioName", studio.name || "");

    renderNavSocial(data);
    renderHero(data);
    renderAbout(data);
    renderServices(data);
    renderGallery(data);
    renderBooking(data);
    renderFooter(data);
    wireJumps();
    wireHashState();
  }

  function init() {
    loadContent()
      .then(function (data) {
        state.data = data;
        renderAll(data);
        applyBookingHash(window.location.hash, { immediate: true });
      })
      .catch(function (error) {
        renderLoadError(error);
        if (window.console && typeof window.console.error === "function") {
          window.console.error("[IBR] Content load failed:", error);
        }
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
