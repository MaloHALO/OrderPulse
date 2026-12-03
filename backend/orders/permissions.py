from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """Доступ только для пользователей с ролью «Администратор»."""

    message = "Действие доступно только администратору."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_admin_role)
