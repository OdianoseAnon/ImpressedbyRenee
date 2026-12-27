/* ==========================================================================
   Impressed by Renee — content loader and renderer
   Reads content/site.json and paints the page. Keeps a reserved payment
   hook so a checkout provider can be attached in V2 without touching markup.
   ========================================================================== */

(function () {
  "use strict";

  var CONTENT_URL = "content/site.json";
  var VERSION = "0.1.0";
  var state = { data: null };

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
    if (/^(https?:|mailto:|sms:|tel:|#)/i.test(value)) return value;
    return "#";
  }

  function pad2(number) {
    return number < 10 ? "0" + number : String(number);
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

  /* ---------- renderers ---------- */

  function ctaMarkup(cta, modifier) {
    if (!cta || !cta.label) return "";
    return (
      '<a class="' +
      esc(modifier || "btn") +
      '" href="' +
      esc(safeHref(cta.href)) +
      '">' +
      esc(cta.label) +
      "</a>"
    );
  }

  function renderHero(data) {
    var hero = data.hero || {};
    var host = mount("hero");
    if (!host) return;

    var stickers = (hero.stickers || [])
      .map(function (label, index) {
        var tone = index % 3 === 1 ? " sticker--rose" : index % 3 === 2 ? " sticker--accent" : "";
        return '<li class="sticker' + tone + '">' + esc(label) + "</li>";
      })
      .join("");

    host.innerHTML =
      '<div class="hero__grid">' +
      '<div class="hero__copy">' +
      '<p class="eyebrow">' +
      esc(hero.eyebrow) +
      "</p>" +
      '<h1 class="hero__headline" id="hero-heading">' +
      esc(hero.headline) +
      "</h1>" +
      '<p class="hero__subhead">' +
      esc(hero.subhead) +
      "</p>" +
      '<div class="hero__actions">' +
      ctaMarkup(hero.primaryCta, "btn btn--primary") +
      ctaMarkup(hero.secondaryCta, "btn btn--ghost") +
      "</div>" +
      (stickers ? '<ul class="hero__stickers">' + stickers + "</ul>" : "") +
      '<p class="hero__statline">' +
      esc(hero.statLine) +
      "</p>" +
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

    var facts = (about.facts || [])
      .map(function (fact) {
        return (
          '<div class="facts__row"><dt>' +
          esc(fact.label) +
          "</dt><dd>" +
          esc(fact.value) +
          "</dd></div>"
        );
      })
      .join("");

    host.innerHTML =
      '<div class="about__grid">' +
      '<div class="about__media">' +
      '<figure class="photo-card">' +
      '<div class="photo-card__frame">' +
      imgHtml(about.image, "photo-card__img", "Studio photo") +
      "</div>" +
      '<figcaption class="photo-card__caption">' +
      esc(about.image && about.image.caption) +
      "</figcaption>" +
      "</figure>" +
      "</div>" +
      '<div class="about__copy">' +
      '<p class="eyebrow">' +
      esc(about.eyebrow) +
      "</p>" +
      '<h2 class="about__title" id="about-heading">' +
      esc(about.heading) +
      "</h2>" +
      '<div class="about__paragraphs">' +
      paragraphs +
      "</div>" +
      (facts ? '<dl class="facts">' + facts + "</dl>" : "") +
      "</div>" +
      "</div>";

    hydrateMedia(host);
  }

  function renderServices(data) {
    var services = data.services || {};
    var payment = data.payment || {};
    var studio = data.studio || {};
    var host = mount("services");
    if (!host) return;

    var items = (services.items || [])
      .map(function (item, index) {
        var tags = (item.tags || [])
          .map(function (tag) {
            return '<span class="tag">' + esc(tag) + "</span>";
          })
          .join("");

        var action = payment.enabled
          ? '<button class="btn" type="button" data-pay data-service-id="' +
            esc(item.id) +
            '" data-service-name="' +
            esc(item.name) +
            '" data-amount="' +
            esc(item.deposit) +
            '">' +
            esc(payment.buttonLabel || "Pay deposit") +
            "</button>"
          : '<a class="btn btn--ghost" href="#booking">Book this tier</a>';

        return (
          '<li class="service" data-index="№ ' +
          pad2(index + 1) +
          '">' +
          '<div class="service__head">' +
          '<h3 class="service__name">' +
          esc(item.name) +
          "</h3>" +
          '<span class="service__price">' +
          esc(item.price) +
          "</span>" +
          "</div>" +
          '<p class="service__meta">' +
          esc(item.duration) +
          "</p>" +
          '<p class="service__desc">' +
          esc(item.description) +
          "</p>" +
          (tags ? '<div class="service__tags">' + tags + "</div>" : "") +
          '<div class="service__actions">' +
          action +
          "</div>" +
          "</li>"
        );
      })
      .join("");

    var paymentNote = payment.enabled
      ? ""
      : '<p class="deposit-note">' + esc(payment.disabledNote) + "</p>";

    host.innerHTML =
      '<div class="section-head">' +
      '<p class="eyebrow">' +
      esc(services.eyebrow) +
      "</p>" +
      '<h2 class="section-head__title" id="services-heading">' +
      esc(services.heading) +
      "</h2>" +
      '<p class="section-head__note">' +
      esc(services.note) +
      "</p>" +
      "</div>" +
      '<ul class="service-grid">' +
      items +
      "</ul>" +
      paymentNote;

    host.querySelectorAll("[data-pay]").forEach(function (button) {
      button.addEventListener("click", function () {
        window.IBR.openCheckout({
          serviceId: button.dataset.serviceId,
          serviceName: button.dataset.serviceName,
          amount: Number(button.dataset.amount) || 0,
          currency: payment.currency || "USD",
          studio: studio.name || "Impressed by Renee"
        });
      });
    });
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
      '<div class="section-head">' +
      '<p class="eyebrow">' +
      esc(gallery.eyebrow) +
      "</p>" +
      '<h2 class="section-head__title" id="gallery-heading">' +
      esc(gallery.heading) +
      "</h2>" +
      '<p class="section-head__note">' +
      esc(gallery.note) +
      "</p>" +
      "</div>" +
      '<div class="gallery-grid">' +
      tiles +
      "</div>";

    hydrateMedia(host);
  }

  function renderBooking(data) {
    var booking = data.booking || {};
    var studio = data.studio || {};
    var host = mount("booking");
    if (!host) return;

    var steps = (booking.steps || [])
      .map(function (step) {
        return (
          '<li class="step">' +
          '<span class="step__num" aria-hidden="true">' +
          esc(step.step) +
          "</span>" +
          '<h3 class="step__title">' +
          esc(step.title) +
          "</h3>" +
          '<p class="step__body">' +
          esc(step.body) +
          "</p>" +
          "</li>"
        );
      })
      .join("");

    var channels = (booking.channels || [])
      .map(function (channel) {
        return (
          '<li class="contact-list__item">' +
          '<a href="' +
          esc(safeHref(channel.href)) +
          '">' +
          '<span class="contact-list__label">' +
          esc(channel.label) +
          "</span>" +
          '<span class="contact-list__value">' +
          esc(channel.value) +
          "</span>" +
          "</a>" +
          "</li>"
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
      '<div class="section-head">' +
      '<p class="eyebrow">' +
      esc(booking.eyebrow) +
      "</p>" +
      '<h2 class="section-head__title" id="booking-heading">' +
      esc(booking.heading) +
      "</h2>" +
      '<p class="section-head__note">' +
      esc(booking.intro) +
      "</p>" +
      "</div>" +
      '<div class="booking__grid">' +
      "<div>" +
      '<ol class="steps">' +
      steps +
      "</ol>" +
      (booking.depositNote ? '<p class="deposit-note">' + esc(booking.depositNote) + "</p>" : "") +
      "</div>" +
      '<aside class="contact-card" aria-label="Contact the studio">' +
      '<span class="contact-card__stamp">' +
      esc(booking.badge || "By appointment") +
      "</span>" +
      '<h3 class="contact-card__title">' +
      esc(studio.name) +
      "</h3>" +
      '<ul class="contact-list">' +
      channels +
      "</ul>" +
      (hours ? '<dl class="hours">' + hours + "</dl>" : "") +
      '<p class="contact-card__note">' +
      esc(studio.responseNote) +
      "</p>" +
      "</aside>" +
      "</div>";
  }

  function renderFooter(data) {
    var footer = data.footer || {};
    var studio = data.studio || {};
    var meta = data.meta || {};
    var host = mount("footer");
    if (!host) return;

    var instagram = studio.instagram || {};
    var links = [
      { label: "Prices", href: "#services" },
      { label: "Gallery", href: "#gallery" },
      { label: "Book", href: "#booking" },
      { label: studio.phoneLabel || "Text", href: studio.smsHref || "#booking" },
      { label: instagram.handle || "Instagram", href: instagram.url || "#booking" }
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
      "</div>" +
      '<p class="footer__note">' +
      esc(footer.note) +
      "</p>" +
      '<p class="footer__meta">' +
      "<span>" +
      esc(studio.city) +
      "</span>" +
      (meta.updated ? "<span>Price list updated " + esc(meta.updated) + "</span>" : "") +
      (footer.credit ? "<span>" + esc(footer.credit) + "</span>" : "") +
      "</p>" +
      "</div>";
  }

  /* ---------- reserved payment hook (V2) ---------- */

  /**
   * Starts a deposit checkout. In V1 payment.enabled is false, so this only
   * explains the current deposit route. Once a provider is chosen:
   *   1. set payment.enabled to true in content/site.json
   *   2. set payment.provider and payment.checkoutEndpoint
   *   3. have the endpoint accept POST JSON { serviceId, serviceName, amount,
   *      currency, studio } and answer with { "url": "<hosted checkout>" }
   * No markup changes are needed for that switch-over.
   */
  function openCheckout(payload) {
    var payment = (state.data && state.data.payment) || {};
    var request = payload || {};

    if (!payment.enabled) {
      showToast(payment.disabledNote || "Online checkout is not enabled yet.");
      return Promise.resolve(false);
    }

    if (!payment.checkoutEndpoint) {
      showToast("The checkout endpoint is not configured yet.");
      return Promise.resolve(false);
    }

    return fetch(payment.checkoutEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        serviceId: request.serviceId || "",
        serviceName: request.serviceName || "",
        amount: Number(request.amount) || 0,
        currency: request.currency || payment.currency || "USD",
        studio: request.studio || ""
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

  window.IBR = {
    version: VERSION,
    get content() {
      return state.data;
    },
    isPaymentEnabled: function () {
      return Boolean(state.data && state.data.payment && state.data.payment.enabled);
    },
    openCheckout: openCheckout
  };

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
    setBind("studioTagline", studio.tagline || "");

    renderHero(data);
    renderAbout(data);
    renderServices(data);
    renderGallery(data);
    renderBooking(data);
    renderFooter(data);
  }

  function init() {
    loadContent()
      .then(function (data) {
        state.data = data;
        renderAll(data);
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
