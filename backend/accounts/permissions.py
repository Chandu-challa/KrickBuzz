"""Role-based permission classes enforced strictly on the backend."""

from rest_framework.permissions import BasePermission

from accounts.models import User


class IsAdminRole(BasePermission):
    """Allows access only to authenticated users whose DB role is ADMIN."""

    message = "Administrator privileges are required for this action."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.ADMIN
        )


class IsFanOrAdmin(BasePermission):
    """Allows access to any authenticated FAN or ADMIN account."""

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in {User.Role.FAN, User.Role.ADMIN}
        )
