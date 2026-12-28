from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from operations.views import HealthCheckView

admin.site.site_header = 'ElectroNova Store Administration'
admin.site.site_title = 'ElectroNova Admin'
admin.site.index_title = 'Inventory, Orders & Payments'

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/categories/', include('categories.urls')),
    path('api/products/', include('products.urls')),
    path('api/cart/', include('cart.urls')),
    path('api/wishlist/', include('wishlist.urls')),
    path('api/coupons/', include('coupons.urls')),
    path('api/orders/', include('orders.urls')),
    path('api/payments/', include('payments.urls')),
    path('api/reviews/', include('reviews.urls')),
    path('api/dashboard/', include('dashboard.urls')),
    path('api/engagement/', include('engagement.urls')),
    path('api/operations/', include('operations.urls')),
    path('api/health/', HealthCheckView.as_view(), name='health-check'),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
