from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import os
import re
import secrets
from typing import Any

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

CURRENCY_SYMBOL = "₦"
TWO_PLACES = Decimal("0.01")
MAX_ITEMS = 100
MAX_QTY = Decimal("1000000")
MAX_PRICE = Decimal("1000000000")

EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
PHONE_PATTERN = re.compile(r"^[0-9+\-\s()]{7,20}$")
RECEIPT_NUMBER_PATTERN = re.compile(r"^[A-Za-z0-9\-]{3,40}$")


def generate_receipt_number() -> str:
    """Generate a unique human-readable receipt number like RCP-20261203-A4F9."""
    today_part = datetime.now().strftime("%Y%m%d")
    random_part = secrets.token_hex(2).upper()
    return f"RCP-{today_part}-{random_part}"


def format_naira(amount: Decimal) -> str:
    """Format a Decimal amount into Nigerian Naira currency string."""
    quantized = amount.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    return f"{CURRENCY_SYMBOL}{quantized:,.2f}"


def parse_decimal(
    raw_value: Any,
    field_label: str,
    *,
    allow_zero: bool = False,
    max_value: Decimal | None = None,
) -> tuple[Decimal | None, str | None]:
    """Safely parse and validate a finite numeric input into a Decimal."""
    if raw_value is None:
        return None, f"{field_label} is required."

    text = str(raw_value).strip().replace(",", "")
    if not text:
        return None, f"{field_label} is required."

    try:
        value = Decimal(text)
    except InvalidOperation:
        return None, f"{field_label} must be a valid number."

    if not value.is_finite():
        return None, f"{field_label} must be a finite number."

    if allow_zero:
        if value < Decimal("0"):
            return None, f"{field_label} cannot be negative."
    else:
        if value <= Decimal("0"):
            return None, f"{field_label} must be greater than zero."

    if max_value is not None and value > max_value:
        return None, f"{field_label} is too large."

    return value, None


def clean_text(value: Any) -> str:
    """Convert a value to a stripped string."""
    if value is None:
        return ""
    return str(value).strip()


def validate_and_calculate_receipt(payload: dict[str, Any]) -> tuple[dict[str, Any] | None, dict[str, str]]:
    """Validate receipt form data and compute all financial totals on the server."""
    errors: dict[str, str] = {}

    business_name = clean_text(payload.get("business_name"))
    business_address = clean_text(payload.get("business_address"))
    business_phone = clean_text(payload.get("business_phone"))
    business_email = clean_text(payload.get("business_email"))

    customer_name = clean_text(payload.get("customer_name"))
    receipt_date_raw = clean_text(payload.get("receipt_date"))
    receipt_number_raw = clean_text(payload.get("receipt_number"))

    if not business_name:
        errors["business_name"] = "Business name is required."
    elif len(business_name) > 120:
        errors["business_name"] = "Business name must be 120 characters or fewer."

    if not business_address:
        errors["business_address"] = "Business address is required."
    elif len(business_address) > 250:
        errors["business_address"] = "Business address must be 250 characters or fewer."

    if not business_phone:
        errors["business_phone"] = "Business phone number is required."
    elif not PHONE_PATTERN.match(business_phone):
        errors["business_phone"] = "Enter a valid phone number (7 to 20 digits or +, -, spaces)."

    if business_email:
        if len(business_email) > 120 or not EMAIL_PATTERN.match(business_email):
            errors["business_email"] = "Enter a valid business email address or leave it blank."

    if not customer_name:
        errors["customer_name"] = "Customer name is required."
    elif len(customer_name) > 120:
        errors["customer_name"] = "Customer name must be 120 characters or fewer."

    formatted_date = ""
    if not receipt_date_raw:
        errors["receipt_date"] = "Receipt date is required."
    else:
        try:
            parsed_date = date.fromisoformat(receipt_date_raw)
            formatted_date = parsed_date.strftime("%d %b %Y")
        except ValueError:
            errors["receipt_date"] = "Enter a valid receipt date (YYYY-MM-DD)."

    if not receipt_number_raw:
        receipt_number = generate_receipt_number()
    elif not RECEIPT_NUMBER_PATTERN.match(receipt_number_raw):
        errors["receipt_number"] = "Receipt number format is invalid."
        receipt_number = receipt_number_raw
    else:
        receipt_number = receipt_number_raw

    raw_items = payload.get("items")
    calculated_items: list[dict[str, Any]] = []
    subtotal = Decimal("0.00")

    if not isinstance(raw_items, list) or len(raw_items) == 0:
        errors["items"] = "Add at least one item to the receipt."
    elif len(raw_items) > MAX_ITEMS:
        errors["items"] = f"You can add up to {MAX_ITEMS} items per receipt."
    else:
        for index, raw_item in enumerate(raw_items):
            if not isinstance(raw_item, dict):
                errors[f"item_{index}"] = f"Item {index + 1} is invalid."
                continue

            description = clean_text(raw_item.get("description"))
            if not description:
                errors[f"item_{index}_description"] = f"Item {index + 1}: Description is required."
            elif len(description) > 150:
                errors[f"item_{index}_description"] = (
                    f"Item {index + 1}: Description must be 150 characters or fewer."
                )

            quantity, qty_error = parse_decimal(
                raw_item.get("quantity"),
                f"Item {index + 1} quantity",
                allow_zero=False,
                max_value=MAX_QTY,
            )
            if qty_error:
                errors[f"item_{index}_quantity"] = qty_error

            unit_price, price_error = parse_decimal(
                raw_item.get("unit_price"),
                f"Item {index + 1} unit price",
                allow_zero=False,
                max_value=MAX_PRICE,
            )
            if price_error:
                errors[f"item_{index}_unit_price"] = price_error

            if description and quantity is not None and unit_price is not None:
                quantized_price = unit_price.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                line_total = (quantity * quantized_price).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
                subtotal += line_total

                # Show whole numbers cleanly (e.g., 2) while preserving fractional quantities (e.g., 1.5).
                qty_normalized = quantity.normalize()
                qty_display = (
                    str(int(qty_normalized))
                    if qty_normalized == qty_normalized.to_integral_value()
                    else format(qty_normalized, "f")
                )

                calculated_items.append(
                    {
                        "description": description,
                        "quantity": qty_display,
                        "unit_price": f"{quantized_price:.2f}",
                        "unit_price_formatted": format_naira(quantized_price),
                        "line_total": f"{line_total:.2f}",
                        "line_total_formatted": format_naira(line_total),
                    }
                )

    raw_discount = payload.get("discount", "0")
    discount_text = clean_text(raw_discount)
    if discount_text == "":
        discount = Decimal("0.00")
    else:
        parsed_discount, discount_error = parse_decimal(
            discount_text,
            "Discount",
            allow_zero=True,
            max_value=MAX_PRICE,
        )
        if discount_error:
            errors["discount"] = discount_error
            discount = Decimal("0.00")
        else:
            assert parsed_discount is not None
            discount = parsed_discount.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    subtotal = subtotal.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    if "discount" not in errors and "items" not in errors and discount > subtotal:
        errors["discount"] = "Discount cannot be greater than the subtotal."

    if errors:
        return None, errors

    final_total = (subtotal - discount).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    receipt_data = {
        "business": {
            "name": business_name,
            "address": business_address,
            "phone": business_phone,
            "email": business_email,
        },
        "customer": {
            "name": customer_name,
        },
        "receipt_number": receipt_number,
        "receipt_date": receipt_date_raw,
        "receipt_date_formatted": formatted_date,
        "items": calculated_items,
        "subtotal": f"{subtotal:.2f}",
        "subtotal_formatted": format_naira(subtotal),
        "discount": f"{discount:.2f}",
        "discount_formatted": format_naira(discount),
        "has_discount": discount > Decimal("0.00"),
        "final_total": f"{final_total:.2f}",
        "final_total_formatted": format_naira(final_total),
        "thank_you_message": "Thank you for your patronage!",
    }
    return receipt_data, {}


def extract_form_payload() -> dict[str, Any]:
    """Extract receipt payload from a standard HTML form POST (progressive enhancement fallback)."""
    descriptions = request.form.getlist("item_description[]")
    quantities = request.form.getlist("item_quantity[]")
    unit_prices = request.form.getlist("item_unit_price[]")

    row_count = max(len(descriptions), len(quantities), len(unit_prices))
    items = [
        {
            "description": descriptions[i] if i < len(descriptions) else "",
            "quantity": quantities[i] if i < len(quantities) else "",
            "unit_price": unit_prices[i] if i < len(unit_prices) else "",
        }
        for i in range(row_count)
    ]

    return {
        "business_name": request.form.get("business_name", ""),
        "business_address": request.form.get("business_address", ""),
        "business_phone": request.form.get("business_phone", ""),
        "business_email": request.form.get("business_email", ""),
        "customer_name": request.form.get("customer_name", ""),
        "receipt_date": request.form.get("receipt_date", ""),
        "receipt_number": request.form.get("receipt_number", ""),
        "discount": request.form.get("discount", "0"),
        "items": items,
    }


@app.route("/", methods=["GET", "POST"])
def index():
    """Render the receipt generator page and handle non-JS form POST fallback."""
    today_iso = date.today().isoformat()

    if request.method == "POST":
        payload = extract_form_payload()
        receipt_data, field_errors = validate_and_calculate_receipt(payload)
        if field_errors:
            return (
                render_template(
                    "index.html",
                    default_date=payload.get("receipt_date") or today_iso,
                    receipt_number=payload.get("receipt_number") or generate_receipt_number(),
                    form_data=payload,
                    server_errors=field_errors,
                    receipt=None,
                ),
                400,
            )

        return render_template(
            "index.html",
            default_date=receipt_data["receipt_date"],
            receipt_number=receipt_data["receipt_number"],
            form_data=payload,
            server_errors={},
            receipt=receipt_data,
        )

    return render_template(
        "index.html",
        default_date=today_iso,
        receipt_number=generate_receipt_number(),
        form_data={},
        server_errors={},
        receipt=None,
    )


@app.get("/api/receipt-number")
def get_receipt_number():
    """Return a newly generated receipt number."""
    return jsonify({"ok": True, "receipt_number": generate_receipt_number()})


@app.post("/api/generate-receipt")
def api_generate_receipt():
    """Validate receipt fields and return backend-calculated totals as JSON."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return (
            jsonify(
                {
                    "ok": False,
                    "error": "Invalid JSON request body.",
                    "field_errors": {},
                }
            ),
            400,
        )

    receipt_data, field_errors = validate_and_calculate_receipt(payload)
    if field_errors:
        first_error = next(iter(field_errors.values()))
        return (
            jsonify(
                {
                    "ok": False,
                    "error": first_error,
                    "field_errors": field_errors,
                }
            ),
            400,
        )

    return jsonify({"ok": True, "receipt": receipt_data})


@app.get("/health")
def health_check():
    """Simple health check endpoint for Render."""
    return jsonify({"status": "ok"}), 200


@app.errorhandler(404)
def not_found(_error):
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "error": "Endpoint not found."}), 404
    return render_template(
        "index.html",
        default_date=date.today().isoformat(),
        receipt_number=generate_receipt_number(),
        form_data={},
        server_errors={},
        receipt=None,
    ), 404


@app.errorhandler(500)
def internal_error(_error):
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "error": "An unexpected server error occurred."}), 500
    return "An unexpected error occurred. Please try again.", 500


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug_mode = os.environ.get("FLASK_DEBUG", "0") == "1"
    app.run(host="0.0.0.0", port=port, debug=debug_mode)
