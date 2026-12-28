import json
import math
import re
import urllib.request
from decimal import Decimal, ROUND_HALF_UP

from django.conf import settings
from django.db.models import DecimalField, ExpressionWrapper, F, Q

from categories.models import Brand, Category
from .models import Product

CATEGORY_SYNONYMS = {
    'smartphones': ['phone', 'phones', 'smartphone', 'smartphones', 'iphone', 'galaxy', 'mobile', '5g'],
    'laptops': ['laptop', 'laptops', 'macbook', 'notebook', 'ultrabook', 'workstation', 'zenbook', 'xps'],
    'headphones': ['headphone', 'headphones', 'earbud', 'earbuds', 'audio', 'anc', 'noise cancelling', 'airpods', 'wh-1000xm5'],
    'smartwatches': ['watch', 'watches', 'smartwatch', 'smartwatches', 'wearable', 'fitness', 'garmin'],
    'tablets': ['tablet', 'tablets', 'ipad', 'slate', 'tab'],
    'cameras': ['camera', 'cameras', 'mirrorless', 'vlogging', 'dslr', 'photography', 'fujifilm', 'alpha'],
    'gaming-accessories': ['gaming', 'esports', 'mouse', 'keyboard', 'controller', 'headset', 'rgb'],
    'computer-accessories': ['dock', 'charger', 'hub', 'webcam', 'thunderbolt', 'accessory', 'accessories'],
}


def compute_emi_options(principal: Decimal) -> list[dict]:
    """Compute realistic No-Cost and standard reducing-balance EMI schedules."""
    p = float(principal)
    if p <= 0:
        return []
    plans = [
        (3, 0.0, 'No-Cost EMI (3 Months)'),
        (6, 0.0, 'No-Cost EMI (6 Months)'),
        (9, 13.0, 'Standard EMI (9 Months)'),
        (12, 14.0, 'Standard EMI (12 Months)'),
        (18, 15.0, 'Extended EMI (18 Months)'),
        (24, 15.5, 'Extended EMI (24 Months)'),
    ]
    options = []
    for months, annual_rate, label in plans:
        if annual_rate == 0:
            monthly = round(p / months, 2)
            total_payable = round(monthly * months, 2)
        else:
            r = (annual_rate / 100.0) / 12.0
            factor = (1 + r) ** months
            monthly = round((p * r * factor) / (factor - 1), 2)
            total_payable = round(monthly * months, 2)
        interest = max(0.0, round(total_payable - p, 2))
        options.append(
            {
                'months': months,
                'annual_interest_percent': annual_rate,
                'label': label,
                'monthly_emi': f'{monthly:.2f}',
                'total_interest': f'{interest:.2f}',
                'total_payable': f'{total_payable:.2f}',
                'is_no_cost': annual_rate == 0,
            }
        )
    return options


def _parse_amount_token(num_str: str, suffix: str | None) -> Decimal:
    cleaned = num_str.replace(',', '')
    val = Decimal(cleaned)
    if suffix and suffix.lower() == 'k':
        val *= Decimal('1000')
    return val


def parse_natural_language_query(raw_query: str) -> dict:
    """Extract structured search filters (category, brand, budget, sort, keywords) from natural language."""
    q = (raw_query or '').strip()
    lower = q.lower()

    parsed = {
        'raw_query': q,
        'category_slug': None,
        'brand_slug': None,
        'max_price': None,
        'min_price': None,
        'in_stock': 'in stock' in lower or 'available' in lower,
        'on_sale': any(w in lower for w in ('deal', 'deals', 'discount', 'offer', 'sale', 'cheap')),
        'ordering': '-rating_avg',
        'keywords': [],
    }

    # Price ceiling: "under 30000", "below 50k", "less than ₹1,50,000"
    m_max = re.search(r'(?:under|below|less than|max|budget|upto|up to)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k)?', lower)
    if m_max:
        parsed['max_price'] = _parse_amount_token(m_max.group(1), m_max.group(2))

    # Price floor: "above 20000", "over 10k"
    m_min = re.search(r'(?:above|over|more than|min|starting)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k)?', lower)
    if m_min:
        parsed['min_price'] = _parse_amount_token(m_min.group(1), m_min.group(2))

    # Sort intent
    if any(w in lower for w in ('cheapest', 'lowest price', 'budget', 'affordable')):
        parsed['ordering'] = 'effective_price'
    elif any(w in lower for w in ('best', 'top', 'highest rated', 'premium', 'flagship')):
        parsed['ordering'] = '-rating_avg'
    elif any(w in lower for w in ('newest', 'latest', 'new')):
        parsed['ordering'] = '-created_at'
    elif any(w in lower for w in ('popular', 'trending', 'bestseller')):
        parsed['ordering'] = '-sold_count'

    # Category match
    for slug, syns in CATEGORY_SYNONYMS.items():
        if any(re.search(rf'\b{re.escape(s)}\b', lower) for s in syns):
            parsed['category_slug'] = slug
            break

    # Brand match
    for brand in Brand.objects.filter(is_active=True):
        if re.search(rf'\b{re.escape(brand.name.lower())}\b', lower):
            parsed['brand_slug'] = brand.slug
            break

    stop_words = {
        'the', 'a', 'an', 'for', 'with', 'and', 'or', 'under', 'below', 'above', 'over', 'less', 'more',
        'than', 'best', 'top', 'good', 'cheap', 'cheapest', 'buy', 'show', 'me', 'find', 'want', 'need',
        'looking', 'recommend', 'in', 'on', 'to', 'of', 'rs', 'inr', 'budget', 'upto', 'up', 'price',
    }
    tokens = [t for t in re.findall(r'[a-z0-9\-]+', lower) if len(t) > 1 and t not in stop_words and not t.isdigit()]
    # Filter out pure category/brand words already mapped so keyword match isn't overly narrow
    if parsed['category_slug']:
        cat_syns = set(CATEGORY_SYNONYMS.get(parsed['category_slug'], []))
        tokens = [t for t in tokens if t not in cat_syns]
    parsed['keywords'] = tokens[:5]
    return parsed


def execute_nl_search(raw_query: str, limit: int = 12):
    parsed = parse_natural_language_query(raw_query)
    qs = (
        Product.objects.filter(is_active=True)
        .select_related('category', 'brand')
        .prefetch_related('images')
        .annotate(
            effective_price=ExpressionWrapper(
                F('price') * (Decimal('100.00') - F('discount_percent')) / Decimal('100.00'),
                output_field=DecimalField(max_digits=14, decimal_places=4),
            )
        )
    )
    if parsed['category_slug']:
        qs = qs.filter(category__slug=parsed['category_slug'])
    if parsed['brand_slug']:
        qs = qs.filter(brand__slug=parsed['brand_slug'])
    if parsed['max_price'] is not None:
        qs = qs.filter(effective_price__lte=parsed['max_price'])
    if parsed['min_price'] is not None:
        qs = qs.filter(effective_price__gte=parsed['min_price'])
    if parsed['in_stock']:
        qs = qs.filter(stock_quantity__gt=0)
    if parsed['on_sale']:
        qs = qs.filter(discount_percent__gt=0)

    if parsed['keywords']:
        kw_q = Q()
        for kw in parsed['keywords']:
            kw_q |= Q(name__icontains=kw) | Q(short_description__icontains=kw) | Q(description__icontains=kw)
        narrowed = qs.filter(kw_q)
        if narrowed.exists():
            qs = narrowed

    results = list(qs.order_by(parsed['ordering'])[:limit])
    serialized_parsed = {
        **parsed,
        'max_price': str(parsed['max_price']) if parsed['max_price'] is not None else None,
        'min_price': str(parsed['min_price']) if parsed['min_price'] is not None else None,
    }
    return serialized_parsed, results


def build_ai_comparison_verdict(products: list[Product]) -> dict:
    """Generate a structured, factual AI comparison verdict across 2-4 compared products."""
    if not products:
        return {}
    best_value = min(products, key=lambda p: p.discounted_price)
    highest_rated = max(products, key=lambda p: (p.rating_avg, p.review_count))
    most_specs = max(products, key=lambda p: len(p.specifications or {}))
    biggest_discount = max(products, key=lambda p: p.discount_percent)

    highlights = [
        f"Best Value: {best_value.name} at ₹{best_value.discounted_price:,.0f}.",
        f"Top Rated: {highest_rated.name} ({highest_rated.rating_avg}★ from {highest_rated.review_count} reviews).",
    ]
    if biggest_discount.discount_percent > 0:
        highlights.append(
            f"Best Deal: {biggest_discount.name} saves {int(biggest_discount.discount_percent)}% off MRP."
        )

    summary = (
        f"Comparing {len(products)} options: choose {best_value.name} for the lowest entry price "
        f"(₹{best_value.discounted_price:,.0f}), or {highest_rated.name} for highest customer satisfaction "
        f"({highest_rated.rating_avg}★). {most_specs.name} offers the richest technical specification sheet "
        f"with {len(most_specs.specifications or {})} documented specs."
    )

    return {
        'best_value_slug': best_value.slug,
        'highest_rated_slug': highest_rated.slug,
        'most_specs_slug': most_specs.slug,
        'summary': summary,
        'highlights': highlights,
    }


def run_ai_shopping_assistant(message: str, user=None) -> dict:
    """Catalog-grounded AI shopping assistant with optional Gemini enhancement."""
    parsed, matched_products = execute_nl_search(message, limit=4)
    if not matched_products:
        matched_products = list(
            Product.objects.filter(is_active=True, stock_quantity__gt=0)
            .select_related('category', 'brand')
            .prefetch_related('images')
            .order_by('-is_featured', '-rating_avg')[:4]
        )

    catalog_lines = [
        f"- {p.name} ({p.brand.name}, {p.category.name}): ₹{p.discounted_price:,.0f} "
        f"[{int(p.discount_percent)}% off], Stock: {p.stock_quantity}, Rating: {p.rating_avg}★, "
        f"Warranty: {p.warranty_months}m, Summary: {p.short_description}"
        for p in matched_products
    ]

    user_context = ''
    if user and user.is_authenticated:
        loyalty_pts = getattr(getattr(user, 'loyalty', None), 'points_balance', 0)
        user_context = f'Customer {user.first_name or user.username} has {loyalty_pts} loyalty points available. '

    reply_text = None
    gemini_key = getattr(settings, 'GEMINI_API_KEY', '')
    if gemini_key:
        try:
            prompt = (
                "You are ElectroNova's concise electronics shopping assistant. "
                "Recommend ONLY from the verified catalog items listed below with exact INR prices. "
                f"{user_context}\nCustomer query: {message}\n\nVerified catalog:\n" + "\n".join(catalog_lines)
            )
            req = urllib.request.Request(
                f'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}',
                data=json.dumps({'contents': [{'parts': [{'text': prompt}]}]}).encode('utf-8'),
                headers={'Content-Type': 'application/json'},
                method='POST',
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                reply_text = data['candidates'][0]['content']['parts'][0]['text']
        except Exception:
            reply_text = None

    if not reply_text:
        filters_used = []
        if parsed.get('category_slug'):
            filters_used.append(f"category '{parsed['category_slug']}'")
        if parsed.get('brand_slug'):
            filters_used.append(f"brand '{parsed['brand_slug']}'")
        if parsed.get('max_price'):
            filters_used.append(f"budget under ₹{Decimal(parsed['max_price']):,.0f}")
        intro = f"Based on {', '.join(filters_used)}, " if filters_used else "Based on your request, "
        top = matched_products[0] if matched_products else None
        if top:
            reply_text = (
                f"{intro}here are the top ElectroNova matches. My #1 pick is the {top.name} "
                f"at ₹{top.discounted_price:,.0f} ({top.rating_avg}★, {top.warranty_months}-month warranty) — "
                f"{top.short_description} {user_context}"
            ).strip()
        else:
            reply_text = "I couldn't find an exact catalog match. Try searching by category like laptops, headphones, or smartphones."

    return {
        'reply': reply_text,
        'parsed_intent': parsed,
        'products': matched_products,
        'suggested_prompts': [
            'Best ANC headphones under ₹30,000',
            'Compare flagship Apple laptops',
            'Top rated gaming mouse on sale',
            'Mirrorless cameras for creators',
        ],
    }
