from rest_framework.permissions import BasePermission


class IsStoreOwner(BasePermission):
    """Allow access only to authenticated store owner / staff accounts."""

    message = 'Store owner privileges are required to perform this action.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_store_owner)
