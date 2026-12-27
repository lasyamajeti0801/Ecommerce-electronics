from decimal import Decimal
from django.db.models import DecimalField, ExpressionWrapper, F
import django_filters

from .models import Product


class ProductFilter(django_filters.FilterSet):
    category = django_filters.CharFilter(method='filter_category')
    brand = django_filters.CharFilter(method='filter_brand')
    min_price = django_filters.NumberFilter(method='filter_min_price')
    max_price = django_filters.NumberFilter(method='filter_max_price')
    min_rating = django_filters.NumberFilter(field_name='rating_avg', lookup_expr='gte')
    in_stock = django_filters.BooleanFilter(method='filter_in_stock')
    featured = django_filters.BooleanFilter(field_name='is_featured')
    trending = django_filters.BooleanFilter(field_name='is_trending')
    bestseller = django_filters.BooleanFilter(field_name='is_bestseller')
    on_sale = django_filters.BooleanFilter(method='filter_on_sale')

    class Meta:
        model = Product
        fields = ['category', 'brand', 'featured', 'trending', 'bestseller']

    def filter_category(self, queryset, name, value):
        slugs = [v.strip() for v in value.split(',') if v.strip()]
        if not slugs:
            return queryset
        if all(s.isdigit() for s in slugs):
            return queryset.filter(category_id__in=[int(s) for s in slugs])
        return queryset.filter(category__slug__in=slugs)

    def filter_brand(self, queryset, name, value):
        slugs = [v.strip() for v in value.split(',') if v.strip()]
        if not slugs:
            return queryset
        if all(s.isdigit() for s in slugs):
            return queryset.filter(brand_id__in=[int(s) for s in slugs])
        return queryset.filter(brand__slug__in=slugs)

    def _with_effective_price(self, queryset):
        return queryset.annotate(
            effective_price=ExpressionWrapper(
                F('price') * (Decimal('100.00') - F('discount_percent')) / Decimal('100.00'),
                output_field=DecimalField(max_digits=14, decimal_places=4),
            )
        )

    def filter_min_price(self, queryset, name, value):
        return self._with_effective_price(queryset).filter(effective_price__gte=value)

    def filter_max_price(self, queryset, name, value):
        return self._with_effective_price(queryset).filter(effective_price__lte=value)

    def filter_in_stock(self, queryset, name, value):
        if value is True:
            return queryset.filter(stock_quantity__gt=0)
        if value is False:
            return queryset.filter(stock_quantity=0)
        return queryset

    def filter_on_sale(self, queryset, name, value):
        if value is True:
            return queryset.filter(discount_percent__gt=0)
        return queryset
