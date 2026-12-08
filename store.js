(() => {
  "use strict";

  const { products, whatsappNumber } = storefrontCatalogue;
  const get = id => document.getElementById(id);
  const bagDialog = get("bag-dialog");
  const storageKey = "agutfeeling.bag.v1";
  const localTabPrefix = "agutfeeling-portable-cart:";
  const paymentChoices = Array.from(get("payment").options, option => option.value);

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(name) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(ns, "use");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    return svg;
  }

  function button(className, label, onClick) {
    const node = element("button", className);
    node.type = "button";
    node.setAttribute("aria-label", label);
    node.addEventListener("click", onClick);
    return node;
  }

  function photo(src, alt, lazy = false) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = alt;
    if (lazy) img.loading = "lazy";
    img.decoding = lazy ? "async" : "sync";
    return img;
  }

  function findSelection(line) {
    const product = products.find(item => item.id === line.productId);
    const colour = product?.colours.find(item => item.id === line.colourId);
    return { product, colour };
  }

  function loadBag() {
    const empty = { lines: [], payment: "" };
    try {
      const localTab = location.protocol === "file:" && window.name.startsWith(localTabPrefix);
      const saved = JSON.parse(localTab ? window.name.slice(localTabPrefix.length) : localStorage.getItem(storageKey));
      if (!Array.isArray(saved?.lines)) return empty;
      const lines = saved.lines.flatMap(line => {
        if (!line || !findSelection(line).colour || !Number.isSafeInteger(line.quantity) || line.quantity < 1) return [];
        return [{
          productId: line.productId, colourId: line.colourId,
          size: typeof line.size === "string" ? line.size.trim().slice(0, 40) : "", quantity: line.quantity
        }];
      });
      return { lines, payment: paymentChoices.includes(saved.payment) ? saved.payment : "" };
    } catch {
      return empty;
    }
  }

  let bag = loadBag();

  function saveBag() {
    const snapshot = JSON.stringify(bag);
    if (location.protocol === "file:") window.name = localTabPrefix + snapshot;
    try { localStorage.setItem(storageKey, snapshot); }
    catch { /* The bag still works for this visit when browser storage is unavailable. */ }
    updateCount();
  }

  function updateCount() {
    const count = bag.lines.reduce((total, line) => total + line.quantity, 0);
    get("bag-count").textContent = count;
    get("open-bag").setAttribute("aria-label", "Open shopping cart, " + count + (count === 1 ? " item" : " items"));
  }

  const heroViews = {
    front: { image: "assets/corduroy-front.jpg", alt: "Cream, Dark Brown and Olive Grey corduroy lined tees arranged face up on a stone floor." },
    back: { image: "assets/corduroy-back.jpg", alt: "Backs of the Olive Grey, Cream and Dark Brown tees stacked to show their label and stitching." }
  };
  const viewButtons = document.querySelectorAll("[data-view]");
  viewButtons.forEach(control => control.addEventListener("click", () => {
    const view = control.dataset.view;
    const image = get("hero-image");
    image.src = heroViews[view].image;
    image.alt = heroViews[view].alt;
    image.classList.toggle("is-back", view === "back");
    viewButtons.forEach(other => other.setAttribute("aria-pressed", String(other === control)));
  }));

  const menuTrigger = get("menu-trigger");
  function setMenu(open) {
    get("mobile-nav").hidden = !open;
    menuTrigger.setAttribute("aria-expanded", String(open));
    menuTrigger.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    menuTrigger.querySelector("use").setAttribute("href", open ? "#i-close" : "#i-menu");
  }
  menuTrigger.addEventListener("click", () => setMenu(get("mobile-nav").hidden));
  get("mobile-nav").querySelectorAll("a").forEach(link => link.addEventListener("click", () => setMenu(false)));
  document.addEventListener("click", event => {
    if (!get("mobile-nav").hidden && !event.target.closest(".site-header")) setMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !get("mobile-nav").hidden) {
      setMenu(false);
      menuTrigger.focus();
    }
  });
  window.matchMedia("(max-width: 44rem)").addEventListener("change", () => setMenu(false));

  function showDialog(dialog, heading) {
    setMenu(false);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    heading.focus({ preventScroll: true });
  }
  document.querySelectorAll("dialog").forEach(dialog => {
    dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
      if (outside) dialog.close();
    });
  });

  function changeLine(index, action) {
    const line = bag.lines[index];
    if (action === "remove") bag.lines.splice(index, 1);
    else line.quantity = Math.max(1, line.quantity + (action === "plus" ? 1 : -1));
    saveBag();
    renderBag();
    const item = get("bag-items").children[Math.min(index, bag.lines.length - 1)];
    const next = item?.querySelector('[data-action="' + action + '"]:not(:disabled)') || item?.querySelector('[data-action="plus"]') || get("empty-bag").querySelector("a");
    next.focus({ preventScroll: true });
  }

  function bagItem(line, index) {
    const { product, colour } = findSelection(line);
    const item = element("li", "bag-item");
    item.append(photo(colour.thumb, product.shortName + " — " + product.gallery[colour.index].caption));
    const info = element("div");
    const title = element("h3");
    const link = element("a", "", product.shortName);
    link.href = product.id + ".html?option=" + encodeURIComponent(colour.id);
    title.append(link);
    info.append(title);
    const sizeLabel = product.sizes.length ? "Size " : "Preferred size ";
    const variant = colour.name + " · " + (line.size ? sizeLabel + line.size : "Size to confirm");
    info.append(element("p", "", variant));
    const actions = element("div", "item-actions");
    const stepper = element("div", "stepper");
    const label = product.shortName + ", " + variant;
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-label", "Quantity for " + label);
    const minus = button("", "Decrease quantity of " + label, () => changeLine(index, "minus"));
    minus.dataset.action = "minus";
    minus.disabled = line.quantity <= 1;
    minus.append(icon("minus"));
    const plus = button("", "Increase quantity of " + label, () => changeLine(index, "plus"));
    plus.dataset.action = "plus";
    plus.append(icon("plus"));
    stepper.append(minus, element("output", "", line.quantity), plus);
    const remove = button("text-link remove-item", "Remove " + label, () => changeLine(index, "remove"));
    remove.dataset.action = "remove";
    remove.textContent = "Remove";
    actions.append(stepper, remove);
    info.append(actions);
    item.append(info);
    return item;
  }

  function setBagHeading(label) {
    get("bag-title").replaceChildren(label, element("span", "", "."));
  }

  function renderBag() {
    const hasItems = bag.lines.length > 0;
    setBagHeading("Your cart");
    get("bag-items").replaceChildren(...bag.lines.map(bagItem));
    get("empty-bag").hidden = hasItems;
    get("filled-bag").hidden = !hasItems;
    get("enquiry-panel").hidden = true;
    get("payment").value = bag.payment;
  }

  function openBag() {
    renderBag();
    showDialog(bagDialog, get("bag-title"));
  }
  get("open-bag").addEventListener("click", openBag);
  bagDialog.querySelectorAll("[data-shop]").forEach(link => link.addEventListener("click", () => {
    bagDialog.close();
    get("shop-title")?.focus({ preventScroll: true });
  }));
  get("payment").addEventListener("change", event => {
    bag.payment = event.target.value;
    saveBag();
  });

  function prepareEnquiry() {
    if (!bag.lines.length) return renderBag();
    const lines = bag.lines.map(line => {
      const { product, colour } = findSelection(line);
      const size = line.size ? (product.sizes.length ? "size " : "preferred size ") + line.size : "size to confirm";
      return line.quantity + " × " + product.name + " — " + colour.name + " (" + size + ")";
    });
    const parts = ["Hi Agutfeeling! I’d like to enquire about these items.", lines.join("\n")];
    if (bag.payment) parts.push("Preferred payment: " + bag.payment);
    parts.push("Could you confirm the available sizes, price and total including delivery? Thank you!");
    const message = parts.join("\n\n");
    get("enquiry-message").value = message;
    const whatsappAction = get("whatsapp-enquiry");
    if (whatsappAction && whatsappNumber) whatsappAction.href = "https://wa.me/" + whatsappNumber + "?text=" + encodeURIComponent(message);
    get("copy-status").textContent = "";
    get("copy-enquiry").textContent = "Copy message";
    setBagHeading(document.body.hasAttribute("data-showcase") ? "Order preview" : "Your enquiry");
    get("filled-bag").hidden = true;
    get("empty-bag").hidden = true;
    get("enquiry-panel").hidden = false;
    bagDialog.scrollTop = 0;
    get("bag-title").focus({ preventScroll: true });
  }

  get("review-enquiry").addEventListener("click", prepareEnquiry);
  get("edit-bag").addEventListener("click", () => {
    renderBag();
    get("bag-title").focus({ preventScroll: true });
  });
  get("copy-enquiry").addEventListener("click", async () => {
    const field = get("enquiry-message");
    let copied = false;
    try {
      await navigator.clipboard.writeText(field.value);
      copied = true;
    } catch {
      field.focus();
      field.select();
      try { copied = document.execCommand("copy"); } catch { /* The message remains selected for manual copying. */ }
    }
    get("copy-enquiry").textContent = copied ? "Message copied" : "Copy message";
    get("copy-status").textContent = copied ? "Message copied to your clipboard." : "Select and copy the message above.";
  });

  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    const reviewing = bagDialog.open && !get("enquiry-panel").hidden;
    bag = loadBag();
    updateCount();
    if (bagDialog.open) {
      if (reviewing && bag.lines.length) prepareEnquiry();
      else renderBag();
    }
  });

  function filterCollection() {
    const filter = get("colour-filter");
    if (!filter) return;
    const cards = Array.from(get("product-grid").querySelectorAll("[data-style]"));
    const apply = () => {
      let visible = 0;
      for (const card of cards) {
        const product = products.find(p => p.id === card.dataset.style);
        const option = product.colours.find(c => c.name === filter.value);
        card.hidden = Boolean(filter.value && !option);
        if (card.hidden) continue;
        visible++;
        const photo = option ? product.gallery[option.index] : product.cover;
        const img = card.querySelector("[data-card-photo]");
        img.src = photo.thumb;
        img.alt = product.shortName + " — " + photo.caption;
        card.querySelector("a").href = product.id + ".html" + (option ? "?option=" + encodeURIComponent(option.id) : "");
        const noun = product.optionLabel === "Design" ? "design" : "colour";
        const count = product.colours.length;
        card.querySelector("[data-card-subtitle]").textContent = option ? option.name : count + " " + noun + (count === 1 ? "" : "s");
      }
      get("collection-status").textContent = visible + (visible === 1 ? " design shown" : " designs shown");
    };
    filter.addEventListener("change", apply);
    window.addEventListener("pageshow", apply);
  }

  function setupZoom() {
    const target = get("zoom-target");
    const dialog = get("zoom-dialog");
    const viewport = get("zoom-viewport");
    const toggle = get("zoom-toggle");
    const finePointer = window.matchMedia("(min-width: 48.01rem) and (any-hover: hover) and (any-pointer: fine)");

    function followPointer(event) {
      if (!finePointer.matches || event.pointerType === "touch") return;
      const rect = target.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width * 100;
      const y = (event.clientY - rect.top) / rect.height * 100;
      target.style.setProperty("--zoom-x", x + "%");
      target.style.setProperty("--zoom-y", y + "%");
      target.classList.add("hover-zoom");
    }
    target.addEventListener("pointerenter", followPointer);
    target.addEventListener("pointermove", followPointer);
    target.addEventListener("pointerleave", () => target.classList.remove("hover-zoom"));

    function setMagnified(large) {
      viewport.classList.toggle("magnified", large);
      toggle.setAttribute("aria-pressed", String(large));
      toggle.textContent = large ? "Fit image" : "Zoom in";
      viewport.scrollLeft = large ? (viewport.scrollWidth - viewport.clientWidth) / 2 : 0;
      viewport.scrollTop = large ? (viewport.scrollHeight - viewport.clientHeight) / 2 : 0;
    }
    target.addEventListener("click", () => {
      const selected = get("detail-image");
      get("zoom-image").src = selected.src;
      get("zoom-image").alt = selected.alt;
      target.classList.remove("hover-zoom");
      showDialog(dialog, get("zoom-title"));
      setMagnified(false);
    });
    toggle.addEventListener("click", () => setMagnified(!viewport.classList.contains("magnified")));
  }

  function setupProduct(product) {
    const form = get("purchase-form");
    const hero = get("detail-image");
    const swatches = Array.from(get("colour-options").querySelectorAll("[data-colour]"));
    const thumbs = Array.from(get("gallery-controls").querySelectorAll("[data-photo]"));
    const requestedId = new URLSearchParams(location.search).get("option");
    let chosen = product.colours.find(c => c.id === requestedId)
      || product.colours.find(c => c.image === product.cover.image)
      || product.colours[0];
    let quantity = 1;

    function showPhoto(index) {
      const photo = product.gallery[index];
      hero.src = photo.image;
      hero.alt = product.shortName + " — " + photo.caption;
      get("gallery-caption").textContent = photo.caption;
      thumbs.forEach(thumb => thumb.setAttribute("aria-pressed", String(Number(thumb.dataset.photo) === index)));
    }
    function selectOption(colour, index, updateUrl) {
      chosen = colour;
      swatches.forEach(control => control.setAttribute("aria-pressed", String(control.dataset.colour === chosen.id)));
      get("colour-name").textContent = chosen.name;
      showPhoto(index);
      if (updateUrl) {
        const url = new URL(location.href);
        url.searchParams.set("option", chosen.id);
        try { history.replaceState(history.state, "", url); }
        catch { /* Local file viewers may restrict updates to the address bar. */ }
      }
    }
    swatches.forEach(control => control.addEventListener("click", () => {
      const colour = product.colours.find(c => c.id === control.dataset.colour);
      selectOption(colour, colour.index, true);
    }));
    thumbs.forEach(control => control.addEventListener("click", () => {
      const index = Number(control.dataset.photo);
      const pictured = product.colours.find(c => c.id === product.gallery[index].colour);
      if (pictured) selectOption(pictured, index, true);
      else showPhoto(index);
    }));
    selectOption(chosen, chosen.index, false);
    setupZoom();

    function setQuantity(next) {
      quantity = Math.max(1, next);
      get("product-quantity").textContent = quantity;
      get("product-minus").disabled = quantity === 1;
    }
    get("product-minus").addEventListener("click", () => setQuantity(quantity - 1));
    get("product-plus").addEventListener("click", () => setQuantity(quantity + 1));
    const custom = get("custom-size");
    function clearSizeError() {
      get("size-error").textContent = "";
      form.querySelector(".size-field").classList.remove("needs-size");
    }
    form.addEventListener("change", event => {
      if (event.target.name !== "size") return;
      clearSizeError();
      if (custom) {
        get("custom-size-wrap").hidden = event.target.value !== "Other";
        if (event.target.value === "Other") custom.focus();
      }
    });
    custom?.addEventListener("input", clearSizeError);
    form.addEventListener("submit", event => {
      event.preventDefault();
      const value = form.querySelector('input[name="size"]:checked')?.value;
      if (!value || (value === "Other" && !custom?.value.trim())) {
        get("size-error").textContent = value === "Other" ? "Enter your preferred size." : "Choose a size to add this item to your cart.";
        form.querySelector(".size-field").classList.add("needs-size");
        (value === "Other" ? custom : form.querySelector('input[name="size"]')).focus();
        return;
      }
      const size = value === "Other" ? custom.value.trim() : value === "Ask the store" ? "" : value;
      const existing = bag.lines.find(line => line.productId === product.id && line.colourId === chosen.id && line.size.toLowerCase() === size.toLowerCase());
      if (existing) existing.quantity += quantity;
      else bag.lines.push({ productId: product.id, colourId: chosen.id, size, quantity });
      saveBag();
      openBag();
    });
  }
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    bag = loadBag();
    updateCount();
    if (bagDialog.open) renderBag();
  });
  filterCollection();
  const product = products.find(p => p.id === document.body.dataset.product);
  if (product) setupProduct(product);
  updateCount();
})();
