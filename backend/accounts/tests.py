"""Stage 5 authentication, JWT, and server-side RBAC tests."""

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User


class AuthenticationAndRBACTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.fan = User.objects.create_user(
            email="fan@example.com",
            password="FanPassword123!",
            name="Fan User",
        )
        self.admin = User.objects.create_superuser(
            email="admin@example.com",
            password="AdminPassword123!",
            name="Admin User",
        )

    def _auth_header(self, token: str) -> dict:
        return {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    def test_signup_creates_fan_and_returns_token_and_user(self):
        response = self.client.post(
            "/api/auth/signup",
            {
                "email": "NewFan@Example.com",
                "password": "NewFanPassword123!",
                "name": "New Fan",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertIn("token", data)
        self.assertEqual(data["user"]["email"], "newfan@example.com")
        self.assertEqual(data["user"]["role"], "FAN")
        self.assertNotIn("password", data["user"])

        created = User.objects.get(email="newfan@example.com")
        self.assertTrue(created.check_password("NewFanPassword123!"))
        self.assertNotEqual(created.password, "NewFanPassword123!")

    def test_signup_ignores_client_supplied_admin_role(self):
        response = self.client.post(
            "/api/auth/signup",
            {
                "email": "hacker@example.com",
                "password": "HackerPassword123!",
                "name": "Sneaky User",
                "role": "ADMIN",
                "is_staff": True,
                "is_superuser": True,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["user"]["role"], "FAN")

        user = User.objects.get(email="hacker@example.com")
        self.assertEqual(user.role, User.Role.FAN)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_signup_rejects_duplicate_email_case_insensitive(self):
        response = self.client.post(
            "/api/auth/signup",
            {
                "email": "FAN@EXAMPLE.COM",
                "password": "AnotherPassword123!",
                "name": "Duplicate Fan",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 409)

    def test_signup_rejects_weak_password(self):
        response = self.client.post(
            "/api/auth/signup",
            {
                "email": "weak@example.com",
                "password": "password",
                "name": "Weak Pass",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_login_succeeds_case_insensitive_and_returns_contract(self):
        response = self.client.post(
            "/api/auth/login",
            {"email": "FAN@example.com", "password": "FanPassword123!"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertIn("token", data)
        self.assertEqual(data["user"]["email"], "fan@example.com")
        self.assertEqual(data["user"]["role"], "FAN")

    def test_login_rejects_wrong_password(self):
        response = self.client.post(
            "/api/auth/login",
            {"email": "fan@example.com", "password": "WrongPassword999!"},
            format="json",
        )
        self.assertEqual(response.status_code, 401)

    def test_protected_me_requires_jwt(self):
        response = self.client.get("/api/auth/me")
        self.assertEqual(response.status_code, 401)

        login_res = self.client.post(
            "/api/auth/login",
            {"email": "fan@example.com", "password": "FanPassword123!"},
            format="json",
        )
        token = login_res.json()["token"]
        authed = self.client.get("/api/auth/me", **self._auth_header(token))
        self.assertEqual(authed.status_code, 200)
        self.assertEqual(authed.json()["user"]["email"], "fan@example.com")

    def test_admin_endpoint_blocks_unauthenticated_and_fan_allows_admin(self):
        # Unauthenticated -> 401
        self.assertEqual(self.client.get("/api/auth/admin-check").status_code, 401)

        # FAN -> 403 Forbidden
        fan_token = self.client.post(
            "/api/auth/login",
            {"email": "fan@example.com", "password": "FanPassword123!"},
            format="json",
        ).json()["token"]
        self.assertEqual(
            self.client.get("/api/auth/admin-check", **self._auth_header(fan_token)).status_code,
            403,
        )

        # ADMIN -> 200 OK
        admin_token = self.client.post(
            "/api/auth/login",
            {"email": "admin@example.com", "password": "AdminPassword123!"},
            format="json",
        ).json()["token"]
        admin_res = self.client.get(
            "/api/auth/admin-check", **self._auth_header(admin_token)
        )
        self.assertEqual(admin_res.status_code, 200)
        self.assertEqual(admin_res.json(), {"status": "ok", "role": "ADMIN"})

    def test_invalid_jwt_is_rejected(self):
        res = self.client.get("/api/auth/me", **self._auth_header("not.a.valid.jwt"))
        self.assertEqual(res.status_code, 401)
