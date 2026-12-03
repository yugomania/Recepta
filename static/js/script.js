(() => {
  const form = document.getElementById("receipt-form");
  const itemsTbody = document.getElementById("items-tbody");
  const rowTemplate = document.getElementById("item-row-template");
  const addItemBtn = document.getElementById("add-item-btn");
  const newNumberBtn = document.getElementById("new-number-btn");
  const resetFormBtn = document.getElementById("reset-form-btn");
  const generateBtn = document.getElementById("generate-btn");
  const printBtn = document.getElementById("print-btn");
  const pdfBtn = document.getElementById("pdf-btn");
  const discountInput = document.getElementById("discount");

  const errorSummary = document.getElementById("form-error-summary");
  const errorSummaryList = document.getElementById("error-summary-list");
  const previewStatus = document.getElementById("preview-status");
  const printTip = document.getElementById("print-tip");

  // Single polite live region for screen reader announcements
  const announcer = document.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.classList.add("visually-hidden");
  document.body.append(announcer);

  let announceTimer;
  let announcedField;

  const formatNaira = (amountNumber) => {
    const safeNumber = Number.isFinite(amountNumber) ? amountNumber : 0;
    return (
      "₦" +
      safeNumber.toLocaleString("en-NG", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    );
  };

  const toKobo = (rawValue) => {
    const num = Number.parseFloat(String(rawValue).trim());
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.round(num * 100);
  };

  const formatDateDisplay = (isoDate) => {
    if (!isoDate) return "";
    const parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    const parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return parsed.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // Accessible error announcement synced with :user-invalid
  const linkError = (el, shown) => {
    const errorId = el.dataset?.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy
      .querySelectorAll('[role="img"][aria-label]')
      .forEach((n) => n.replaceWith(`${n.getAttribute("aria-label")}: `));
    return copy.textContent.replace(/\s+/g, " ").trim();
  };

  const announceError = (el) => {
    const error = el.dataset?.error ? document.getElementById(el.dataset.error) : null;
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
    clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(error);
    }, 500);
  };

  const flagged = new WeakSet();
  const announced = new WeakSet();
  const supportsUserInvalid = CSS.supports("selector(:user-invalid)");

  const syncAria = (el, announce = false) => {
    if (!el.matches?.("input, select, textarea")) return;
    const invalid = supportsUserInvalid
      ? el.matches(":user-invalid")
      : el.classList.contains("user-invalid-fallback");

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = "";
      }
    }
  };

  // Fallback for browsers lacking :user-invalid
  const dirtyState = new WeakMap();
  const updateFallback = (input) => {
    const isValid = input.validity.valid;
    input.classList.toggle("user-invalid-fallback", !isValid);
    input.classList.toggle("user-valid-fallback", isValid);
    syncAria(input, !isValid);
  };

  const initFieldAccessibility = (root = form) => {
    root.querySelectorAll("input, select, textarea").forEach((el) => {
      if (!el.hasAttribute("aria-invalid")) {
        el.setAttribute("aria-invalid", "false");
      }
      syncAria(el);
    });
  };

  form.addEventListener(
    "blur",
    (e) => {
      const target = e.target;
      if (!target.checkValidity) return;
      if (!supportsUserInvalid) {
        const state = dirtyState.get(target) || { hasInteracted: false, hasBlurred: false };
        state.hasBlurred = true;
        dirtyState.set(target, state);
        if (state.hasInteracted) updateFallback(target);
      } else {
        syncAria(target, true);
      }
    },
    true
  );

  form.addEventListener("input", (e) => {
    const target = e.target;
    if (!supportsUserInvalid && target.checkValidity) {
      const state = dirtyState.get(target) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(target, state);
      if (state.hasBlurred) updateFallback(target);
    } else if (target.hasAttribute("aria-invalid")) {
      syncAria(target);
    }
  });

  form.addEventListener(
    "change",
    (e) => {
      const target = e.target;
      if (!supportsUserInvalid && target.checkValidity) {
        const state = dirtyState.get(target) || { hasInteracted: false, hasBlurred: false };
        state.hasInteracted = true;
        dirtyState.set(target, state);
        if (state.hasBlurred) updateFallback(target);
      } else {
        syncAria(target, true);
      }
    },
    true
  );

  form.addEventListener(
    "invalid",
    (e) => {
      announced.add(e.target);
      if (!supportsUserInvalid) {
        dirtyState.set(e.target, { hasInteracted: true, hasBlurred: true });
        updateFallback(e.target);
      } else {
        syncAria(e.target);
      }
    },
    true
  );

  // Live calculation helper (client-side preview only; backend remains authoritative)
  const updateLiveCalculations = () => {
    const rows = itemsTbody.querySelectorAll(".item-row");
    let subtotalKobo = 0;

    rows.forEach((row) => {
      const qtyRaw = row.querySelector(".item-qty").value;
      const priceRaw = row.querySelector(".item-price").value;
      const qty = Number.parseFloat(qtyRaw);
      const priceKobo = toKobo(priceRaw);

      let rowTotalKobo = 0;
      if (Number.isFinite(qty) && qty > 0 && priceKobo !== null) {
        rowTotalKobo = Math.round(qty * priceKobo);
      }
      subtotalKobo += rowTotalKobo;
      row.querySelector(".row-amount").textContent = formatNaira(rowTotalKobo / 100);
    });

    const discountKoboRaw = toKobo(discountInput.value || "0");
    const discountKobo = discountKoboRaw !== null ? discountKoboRaw : 0;

    if (discountKobo > subtotalKobo) {
      discountInput.setCustomValidity("Discount cannot exceed subtotal.");
    } else {
      discountInput.setCustomValidity("");
    }

    const appliedDiscountKobo = Math.min(discountKobo, subtotalKobo);
    const totalKobo = Math.max(0, subtotalKobo - appliedDiscountKobo);

    document.getElementById("live-subtotal").textContent = formatNaira(subtotalKobo / 100);
    document.getElementById("live-discount").textContent = formatNaira(appliedDiscountKobo / 100);
    document.getElementById("live-total").textContent = formatNaira(totalKobo / 100);

    updateRemoveButtonsState();
    updateDraftPreview();
  };

  const updateRemoveButtonsState = () => {
    const buttons = itemsTbody.querySelectorAll(".remove-item-btn");
    const singleRow = buttons.length <= 1;
    buttons.forEach((btn) => {
      btn.disabled = singleRow;
      btn.title = singleRow ? "At least one item is required" : "Remove this item";
    });
  };

  const setPreviewStatus = (verified) => {
    if (verified) {
      previewStatus.textContent = "Generated & Verified";
      previewStatus.classList.remove("status-draft");
      previewStatus.classList.add("status-verified");
    } else {
      previewStatus.textContent = "Draft Preview";
      previewStatus.classList.remove("status-verified");
      previewStatus.classList.add("status-draft");
    }
  };

  const renderPreviewItems = (items) => {
    const tbody = document.getElementById("pv-items-body");
    tbody.textContent = "";

    if (!items.length) {
      const emptyTr = document.createElement("tr");
      emptyTr.className = "empty-preview-row";
      const emptyTd = document.createElement("td");
      emptyTd.colSpan = 4;
      emptyTd.textContent = "Add items on the left and click Generate Receipt to preview.";
      emptyTr.appendChild(emptyTd);
      tbody.appendChild(emptyTr);
      return;
    }

    items.forEach((item) => {
      const tr = document.createElement("tr");

      const descTd = document.createElement("td");
      descTd.textContent = item.description;

      const qtyTd = document.createElement("td");
      qtyTd.className = "num-col";
      qtyTd.textContent = item.quantity;

      const priceTd = document.createElement("td");
      priceTd.className = "num-col";
      priceTd.textContent = item.unit_price_formatted;

      const totalTd = document.createElement("td");
      totalTd.className = "num-col";
      totalTd.textContent = item.line_total_formatted;

      tr.append(descTd, qtyTd, priceTd, totalTd);
      tbody.appendChild(tr);
    });
  };

  const updateDraftPreview = () => {
    setPreviewStatus(false);

    const bName = document.getElementById("business_name").value.trim() || "Your Business Name";
    const bAddr =
      document.getElementById("business_address").value.trim() || "Business address will appear here";
    const bPhone = document.getElementById("business_phone").value.trim() || "0800 000 0000";
    const bEmail = document.getElementById("business_email").value.trim();
    const cName = document.getElementById("customer_name").value.trim() || "Customer Name";
    const rDate = document.getElementById("receipt_date").value;
    const rNum = document.getElementById("receipt_number").value.trim();

    document.getElementById("pv-business-name").textContent = bName;
    document.getElementById("pv-business-address").textContent = bAddr;
    document.getElementById("pv-business-phone").textContent = bPhone;

    const emailWrap = document.getElementById("pv-business-email-wrap");
    const emailEl = document.getElementById("pv-business-email");
    if (bEmail) {
      emailEl.textContent = bEmail;
      emailWrap.classList.remove("is-hidden");
    } else {
      emailEl.textContent = "";
      emailWrap.classList.add("is-hidden");
    }

    document.getElementById("pv-customer-name").textContent = cName;
    document.getElementById("pv-receipt-date").textContent = formatDateDisplay(rDate);
    document.getElementById("pv-receipt-number").textContent = rNum;

    const draftItems = [];
    let subtotalKobo = 0;

    itemsTbody.querySelectorAll(".item-row").forEach((row) => {
      const desc = row.querySelector(".item-desc").value.trim();
      const qtyRaw = row.querySelector(".item-qty").value.trim();
      const priceRaw = row.querySelector(".item-price").value.trim();
      const qty = Number.parseFloat(qtyRaw);
      const priceKobo = toKobo(priceRaw);

      if (desc && Number.isFinite(qty) && qty > 0 && priceKobo !== null) {
        const lineKobo = Math.round(qty * priceKobo);
        subtotalKobo += lineKobo;
        draftItems.push({
          description: desc,
          quantity: qtyRaw,
          unit_price_formatted: formatNaira(priceKobo / 100),
          line_total_formatted: formatNaira(lineKobo / 100),
        });
      }
    });

    renderPreviewItems(draftItems);

    const discountKoboRaw = toKobo(discountInput.value || "0");
    const discountKobo =
      discountKoboRaw !== null ? Math.min(discountKoboRaw, subtotalKobo) : 0;
    const finalKobo = Math.max(0, subtotalKobo - discountKobo);

    document.getElementById("pv-subtotal").textContent = formatNaira(subtotalKobo / 100);
    const discountRow = document.getElementById("pv-discount-row");
    if (discountKobo > 0) {
      document.getElementById("pv-discount").textContent = `-${formatNaira(discountKobo / 100)}`;
      discountRow.classList.remove("is-hidden");
    } else {
      discountRow.classList.add("is-hidden");
    }
    document.getElementById("pv-final-total").textContent = formatNaira(finalKobo / 100);
  };

  const renderVerifiedReceipt = (receipt) => {
    document.getElementById("pv-business-name").textContent = receipt.business.name;
    document.getElementById("pv-business-address").textContent = receipt.business.address;
    document.getElementById("pv-business-phone").textContent = receipt.business.phone;

    const emailWrap = document.getElementById("pv-business-email-wrap");
    const emailEl = document.getElementById("pv-business-email");
    if (receipt.business.email) {
      emailEl.textContent = receipt.business.email;
      emailWrap.classList.remove("is-hidden");
    } else {
      emailEl.textContent = "";
      emailWrap.classList.add("is-hidden");
    }

    document.getElementById("receipt_number").value = receipt.receipt_number;
    document.getElementById("pv-receipt-number").textContent = receipt.receipt_number;
    document.getElementById("pv-receipt-date").textContent = receipt.receipt_date_formatted;
    document.getElementById("pv-customer-name").textContent = receipt.customer.name;

    renderPreviewItems(receipt.items);

    document.getElementById("pv-subtotal").textContent = receipt.subtotal_formatted;
    const discountRow = document.getElementById("pv-discount-row");
    if (receipt.has_discount) {
      document.getElementById("pv-discount").textContent = `-${receipt.discount_formatted}`;
      discountRow.classList.remove("is-hidden");
    } else {
      discountRow.classList.add("is-hidden");
    }

    document.getElementById("pv-final-total").textContent = receipt.final_total_formatted;
    document.getElementById("pv-thank-you").textContent = receipt.thank_you_message;
    setPreviewStatus(true);
  };

  const showErrorSummary = (messages) => {
    errorSummaryList.textContent = "";
    messages.forEach((msg) => {
      const li = document.createElement("li");
      li.textContent = msg;
      errorSummaryList.appendChild(li);
    });
    errorSummary.classList.remove("is-hidden");
    errorSummary.focus();
  };

  const clearErrorSummary = () => {
    errorSummaryList.textContent = "";
    errorSummary.classList.add("is-hidden");
  };

  // Add and remove item rows
  addItemBtn.addEventListener("click", () => {
    const fragment = rowTemplate.content.cloneNode(true);
    itemsTbody.appendChild(fragment);
    const newRow = itemsTbody.lastElementChild;
    initFieldAccessibility(newRow);
    updateLiveCalculations();
    newRow.querySelector(".item-desc").focus();
  });

  itemsTbody.addEventListener("click", (e) => {
    const removeBtn = e.target.closest(".remove-item-btn");
    if (!removeBtn) return;

    const rows = itemsTbody.querySelectorAll(".item-row");
    if (rows.length <= 1) return;

    const row = removeBtn.closest(".item-row");
    row.remove();
    updateLiveCalculations();
    announcer.textContent = "Item removed.";
  });

  // Recalculate whenever any input inside the form changes
  form.addEventListener("input", (e) => {
    if (
      e.target.matches(
        "#business_name, #business_address, #business_phone, #business_email, #customer_name, #receipt_date, #discount, .item-desc, .item-qty, .item-price"
      )
    ) {
      updateLiveCalculations();
    }
  });

  // Fetch a fresh receipt number from the backend
  const fetchNewReceiptNumber = async () => {
    try {
      newNumberBtn.disabled = true;
      const response = await fetch("/api/receipt-number");
      if (!response.ok) throw new Error("Failed to fetch receipt number.");
      const data = await response.json();
      if (data.receipt_number) {
        document.getElementById("receipt_number").value = data.receipt_number;
        updateDraftPreview();
      }
    } catch (_err) {
      announcer.textContent = "Could not fetch a new receipt number right now.";
    } finally {
      newNumberBtn.disabled = false;
    }
  };

  newNumberBtn.addEventListener("click", fetchNewReceiptNumber);

  // Submit form to Python backend for authoritative validation & calculation
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrorSummary();

    const items = [];
    itemsTbody.querySelectorAll(".item-row").forEach((row) => {
      items.push({
        description: row.querySelector(".item-desc").value.trim(),
        quantity: row.querySelector(".item-qty").value.trim(),
        unit_price: row.querySelector(".item-price").value.trim(),
      });
    });

    const payload = {
      business_name: document.getElementById("business_name").value.trim(),
      business_address: document.getElementById("business_address").value.trim(),
      business_phone: document.getElementById("business_phone").value.trim(),
      business_email: document.getElementById("business_email").value.trim(),
      customer_name: document.getElementById("customer_name").value.trim(),
      receipt_date: document.getElementById("receipt_date").value,
      receipt_number: document.getElementById("receipt_number").value.trim(),
      discount: discountInput.value.trim() || "0",
      items,
    };

    generateBtn.disabled = true;
    generateBtn.setAttribute("aria-busy", "true");
    generateBtn.textContent = "Generating...";

    try {
      const response = await fetch("/api/generate-receipt", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        const messages = data.field_errors
          ? Object.values(data.field_errors)
          : [data.error || "Unable to generate receipt."];
        showErrorSummary(messages);
        return;
      }

      renderVerifiedReceipt(data.receipt);
      announcer.textContent = `Receipt ${data.receipt.receipt_number} generated. Total payable is ${data.receipt.final_total_formatted}.`;
    } catch (_err) {
      showErrorSummary(["Network error while contacting the server. Please try again."]);
    } finally {
      generateBtn.disabled = false;
      generateBtn.removeAttribute("aria-busy");
      generateBtn.textContent = "Generate Receipt";
    }
  });

  // Reset form for a fresh receipt
  resetFormBtn.addEventListener("click", async () => {
    clearErrorSummary();
    form.reset();

    // Keep only one clean starter item row
    const rows = itemsTbody.querySelectorAll(".item-row");
    rows.forEach((row, index) => {
      if (index > 0) row.remove();
    });
    const firstRow = itemsTbody.querySelector(".item-row");
    if (firstRow) {
      firstRow.querySelector(".item-desc").value = "";
      firstRow.querySelector(".item-qty").value = "1";
      firstRow.querySelector(".item-price").value = "";
    }

    discountInput.value = "0.00";
    discountInput.setCustomValidity("");

    const today = new Date();
    const localIso = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0"),
    ].join("-");
    document.getElementById("receipt_date").value = localIso;

    form.querySelectorAll("input, textarea").forEach((el) => {
      el.classList.remove("user-invalid-fallback", "user-valid-fallback");
      dirtyState.delete(el);
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
    });

    await fetchNewReceiptNumber();
    updateLiveCalculations();
    document.getElementById("business_name").focus();
  });

  // Print and Save as PDF
  printBtn.addEventListener("click", () => {
    window.print();
  });

  pdfBtn.addEventListener("click", () => {
    printTip.innerHTML =
      'In the print dialog that opens, select <strong>Save as PDF</strong> (or <strong>Microsoft Print to PDF</strong>) as the destination to download your receipt.';
    window.print();
  });

  // Initialize on page load
  initFieldAccessibility(form);
  updateLiveCalculations();
})();
