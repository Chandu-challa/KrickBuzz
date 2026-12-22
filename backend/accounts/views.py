"""Authentication API views: signup, login, current user, and admin role check."""

from django.db import IntegrityError
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import User
from accounts.permissions import IsAdminRole
from accounts.serializers import LoginSerializer, SignupSerializer, UserSerializer


def _build_auth_payload(user: User) -> dict:
    """Issue a fresh SimpleJWT token pair and return the exact assessment contract."""
    refresh = RefreshToken.for_user(user)
    return {
        "token": str(refresh.access_token),
        "refresh": str(refresh),
        "user": UserSerializer(user).data,
    }


class SignupView(APIView):
    """POST /api/auth/signup — public registration, always assigns role=FAN."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SignupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"]
        if User.objects.filter(email=email).exists():
            return Response(
                {"detail": "An account with this email already exists."},
                status=status.HTTP_409_CONFLICT,
            )

        try:
            user = serializer.save()
        except IntegrityError:
            return Response(
                {"detail": "An account with this email already exists."},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(_build_auth_payload(user), status=status.HTTP_201_CREATED)


class LoginView(APIView):
    """POST /api/auth/login — validates credentials and returns JWT + user profile."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            return Response(
                {"detail": "Invalid email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        user = serializer.validated_data["user"]
        return Response(_build_auth_payload(user), status=status.HTTP_200_OK)


class MeView(APIView):
    """GET /api/auth/me — returns the authenticated user profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"user": UserSerializer(request.user).data})


class AdminCheckView(APIView):
    """GET /api/auth/admin-check — verifies server-side ADMIN RBAC enforcement."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        return Response({"status": "ok", "role": request.user.role})
