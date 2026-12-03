import unittest

from app import app


class ReceiptAppTestCase(unittest.TestCase):
    def setUp(self):
        app.config["TESTING"] = True
        self.client = app.test_client()

    def valid_payload(self):
        return {
            "business_name": "Adewale Ventures",
            "business_address": "14 Broad Street, Lagos",
            "business_phone": "0801 234 5678",
            "business_email": "sales@adewale.ng",
            "customer_name": "Chinedu Okafor",
            "receipt_date": "2026-12-03",
            "receipt_number": "RCP-20261203-AB12",
            "discount": "500.00",
            "items": [
                {"description": "Rice (50kg)", "quantity": "2", "unit_price": "45000.50"},
                {"description": "Groundnut Oil (5L)", "quantity": "1.5", "unit_price": "12000"},
            ],
        }

    def test_index_renders_successfully(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        body = response.get_data(as_text=True)
        self.assertIn("Recepta", body)
        self.assertIn("RCP-", body)
        self.assertIn("₦", body)

    def test_health_endpoint(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"status": "ok"})

    def test_new_receipt_number_endpoint(self):
        response = self.client.get("/api/receipt-number")
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data["ok"])
        self.assertTrue(data["receipt_number"].startswith("RCP-"))

    def test_generate_receipt_calculates_accurately(self):
        response = self.client.post("/api/generate-receipt", json=self.valid_payload())
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertTrue(data["ok"])
        receipt = data["receipt"]

        # 2 * 45000.50 = 90001.00; 1.5 * 12000 = 18000.00; subtotal = 108001.00
        # final = 108001.00 - 500.00 = 107501.00
        self.assertEqual(receipt["subtotal"], "108001.00")
        self.assertEqual(receipt["subtotal_formatted"], "₦108,001.00")
        self.assertEqual(receipt["discount"], "500.00")
        self.assertEqual(receipt["discount_formatted"], "₦500.00")
        self.assertTrue(receipt["has_discount"])
        self.assertEqual(receipt["final_total"], "107501.00")
        self.assertEqual(receipt["final_total_formatted"], "₦107,501.00")
        self.assertEqual(receipt["items"][0]["line_total_formatted"], "₦90,001.00")
        self.assertEqual(receipt["items"][1]["line_total_formatted"], "₦18,000.00")

    def test_rejects_negative_quantity(self):
        payload = self.valid_payload()
        payload["items"][0]["quantity"] = "-2"
        response = self.client.post("/api/generate-receipt", json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertFalse(data["ok"])
        self.assertIn("item_0_quantity", data["field_errors"])

    def test_rejects_zero_quantity(self):
        payload = self.valid_payload()
        payload["items"][0]["quantity"] = "0"
        response = self.client.post("/api/generate-receipt", json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertIn("item_0_quantity", data["field_errors"])

    def test_rejects_negative_or_invalid_price(self):
        for bad_price in ["-100", "abc", "NaN", "Infinity"]:
            payload = self.valid_payload()
            payload["items"][0]["unit_price"] = bad_price
            response = self.client.post("/api/generate-receipt", json=payload)
            self.assertEqual(response.status_code, 400)
            data = response.get_json()
            self.assertIn("item_0_unit_price", data["field_errors"])

    def test_rejects_discount_exceeding_subtotal(self):
        payload = self.valid_payload()
        payload["discount"] = "9999999"
        response = self.client.post("/api/generate-receipt", json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertIn("discount", data["field_errors"])

    def test_rejects_empty_items(self):
        payload = self.valid_payload()
        payload["items"] = []
        response = self.client.post("/api/generate-receipt", json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertIn("items", data["field_errors"])

    def test_rejects_invalid_email_when_provided(self):
        payload = self.valid_payload()
        payload["business_email"] = "not-an-email"
        response = self.client.post("/api/generate-receipt", json=payload)
        self.assertEqual(response.status_code, 400)
        data = response.get_json()
        self.assertIn("business_email", data["field_errors"])

    def test_allows_blank_optional_email(self):
        payload = self.valid_payload()
        payload["business_email"] = ""
        response = self.client.post("/api/generate-receipt", json=payload)
        self.assertEqual(response.status_code, 200)

    def test_html_form_post_fallback_works(self):
        response = self.client.post(
            "/",
            data={
                "business_name": "Kano Traders",
                "business_address": "10 Sabon Gari",
                "business_phone": "08031112222",
                "business_email": "",
                "customer_name": "Amina Bello",
                "receipt_date": "2026-12-03",
                "receipt_number": "RCP-20261203-0001",
                "discount": "100",
                "item_description[]": ["Sugar"],
                "item_quantity[]": ["3"],
                "item_unit_price[]": ["1500"],
            },
        )
        self.assertEqual(response.status_code, 200)
        body = response.get_data(as_text=True)
        self.assertIn("Kano Traders", body)
        self.assertIn("₦4,500.00", body)
        self.assertIn("₦4,400.00", body)


if __name__ == "__main__":
    unittest.main()
