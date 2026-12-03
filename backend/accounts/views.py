from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema

from .serializers import (
    AuthResponseSerializer,
    LoginSerializer,
    RegisterSerializer,
    UserSerializer,
)


@extend_schema(tags=["Аутентификация"], summary="Регистрация нового пользователя",
               request=RegisterSerializer, responses=AuthResponseSerializer)
@api_view(["POST"])
@permission_classes([AllowAny])
def register(request):
    """Регистрация нового пользователя (роль — «Пользователь»). Возвращает токен."""
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    return Response(AuthResponseSerializer.build(user), status=status.HTTP_201_CREATED)


@extend_schema(tags=["Аутентификация"], summary="Вход, выдача токена",
               request=LoginSerializer, responses=AuthResponseSerializer)
@api_view(["POST"])
@permission_classes([AllowAny])
def login(request):
    """Вход по логину и паролю, выдача токена."""
    serializer = LoginSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    return Response(AuthResponseSerializer.build(serializer.validated_data["user"]))


@extend_schema(tags=["Аутентификация"], summary="Текущий пользователь",
               responses=UserSerializer)
@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    """Текущий пользователь."""
    return Response(UserSerializer(request.user).data)


@extend_schema(tags=["Аутентификация"], summary="Выход (отзыв токена)",
               request=None, responses={204: None})
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def logout(request):
    """Выход — отзыв токена."""
    Token.objects.filter(user=request.user).delete()
    return Response(status=status.HTTP_204_NO_CONTENT)
