"""URL routes for authentication endpoints."""

from django.urls import path

from accounts.views import AdminCheckView, LoginView, MeView, SignupView

urlpatterns = [
    path("signup", SignupView.as_view(), name="auth-signup"),
    path("login", LoginView.as_view(), name="auth-login"),
    path("me", MeView.as_view(), name="auth-me"),
    path("admin-check", AdminCheckView.as_view(), name="auth-admin-check"),
]
