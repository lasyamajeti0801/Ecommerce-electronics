from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from products.models import Product
from .models import Wishlist, WishlistItem
from .serializers import WishlistSerializer


def get_or_create_wishlist(user):
    wishlist, _ = Wishlist.objects.get_or_create(user=user)
    return wishlist


class WishlistView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        wishlist = get_or_create_wishlist(request.user)
        return Response(WishlistSerializer(wishlist, context={'request': request}).data)


class WishlistAddView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        product_id = request.data.get('product_id')
        product = get_object_or_404(Product, pk=product_id, is_active=True)
        wishlist = get_or_create_wishlist(request.user)
        WishlistItem.objects.get_or_create(wishlist=wishlist, product=product)
        return Response(WishlistSerializer(wishlist, context={'request': request}).data, status=status.HTTP_200_OK)


class WishlistRemoveView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, product_id):
        wishlist = get_or_create_wishlist(request.user)
        WishlistItem.objects.filter(wishlist=wishlist, product_id=product_id).delete()
        return Response(WishlistSerializer(wishlist, context={'request': request}).data, status=status.HTTP_200_OK)


class WishlistShareToggleView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        wishlist = get_or_create_wishlist(request.user)
        is_public = request.data.get('is_public', True)
        wishlist.is_public = bool(is_public)
        wishlist.save(update_fields=['is_public', 'updated_at'])
        return Response(WishlistSerializer(wishlist, context={'request': request}).data)


class SharedWishlistView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, token):
        wishlist = get_object_or_404(Wishlist, share_token=token, is_public=True)
        owner_name = f'{wishlist.user.first_name} {wishlist.user.last_name}'.strip() or wishlist.user.username
        data = WishlistSerializer(wishlist, context={'request': request}).data
        data['owner_name'] = owner_name
        return Response(data)
