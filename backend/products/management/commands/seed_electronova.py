import math
from decimal import Decimal
from io import BytesIO
from datetime import timedelta

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from accounts.models import Address, CustomerProfile, User
from categories.models import Brand, Category
from coupons.models import Coupon
from orders.models import Order, OrderItem
from payments.models import Payment
from products.models import (
    InventoryTransaction,
    Product,
    ProductAnswer,
    ProductBundle,
    ProductBundleItem,
    ProductImage,
    ProductQuestion,
    ProductVariant,
)
from reviews.models import Review, recalculate_product_rating


def _render_studio_product_png(title: str, brand: str, category_slug: str, accent_hex: str, angle: int = 0) -> bytes:
    """Generate a crisp 800x800 studio product image with dark glass lighting and hardware geometry."""
    size = 800
    img = Image.new('RGBA', (size, size), (8, 9, 15, 255))
    draw = ImageDraw.Draw(img, 'RGBA')

    # Parse accent color
    accent_hex = accent_hex.lstrip('#')
    ar = int(accent_hex[0:2], 16)
    ag = int(accent_hex[2:4], 16)
    ab = int(accent_hex[4:6], 16)

    # Radial studio backdrop glow
    cx, cy = (400, 385) if angle == 0 else (420, 395)
    for r in range(340, 20, -12):
        alpha = int(42 * (1 - r / 340) ** 1.6)
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(ar, ag, ab, alpha))

    # Subtle studio floor reflection ellipse
    draw.ellipse((180, 590, 620, 650), fill=(ar, ag, ab, 28))
    draw.ellipse((230, 600, 570, 638), fill=(255, 255, 255, 16))

    # Draw sleek category-specific hardware silhouette
    silver = (210, 218, 232, 255)
    dark_body = (20, 22, 34, 255)
    screen_bg = (14, 16, 28, 255)
    accent = (ar, ag, ab, 230)
    glow_soft = (ar, ag, ab, 95)

    if category_slug == 'smartphones':
        ox = 0 if angle == 0 else 28
        # Chassis
        draw.rounded_rectangle((285 + ox, 130, 515 + ox, 600), radius=40, fill=dark_body, outline=silver, width=4)
        if angle == 0:
            # Front OLED display
            draw.rounded_rectangle((298, 144, 502, 586), radius=30, fill=screen_bg)
            draw.rounded_rectangle((312, 175, 488, 360), radius=18, fill=glow_soft)
            draw.ellipse((365, 152, 435, 166), fill=(5, 5, 10, 255))
            draw.rounded_rectangle((330, 410, 470, 445), radius=12, fill=(32, 35, 52, 255), outline=accent, width=2)
        else:
            # Camera island angle
            draw.rounded_rectangle((305 + ox, 155, 410 + ox, 275), radius=24, fill=(12, 13, 22, 255), outline=silver, width=2)
            for cy_cam in (185, 240):
                draw.ellipse((325 + ox, cy_cam - 18, 361 + ox, cy_cam + 18), fill=(5, 6, 12, 255), outline=accent, width=3)
            draw.ellipse((370 + ox, 195, 398 + ox, 223), fill=(5, 6, 12, 255), outline=silver, width=2)

    elif category_slug == 'laptops':
        # Display lid
        y_off = 0 if angle == 0 else 15
        draw.rounded_rectangle((165, 175 + y_off, 635, 465 + y_off), radius=18, fill=dark_body, outline=silver, width=4)
        draw.rounded_rectangle((182, 192 + y_off, 618, 448 + y_off), radius=10, fill=screen_bg)
        # Abstract geometric wallpaper wave
        draw.polygon([(182, 448 + y_off), (360, 290 + y_off), (618, 350 + y_off), (618, 448 + y_off)], fill=glow_soft)
        draw.ellipse((392, 181 + y_off, 408, 187 + y_off), fill=accent)
        # Aluminum unibody base
        draw.polygon([(120, 520 + y_off), (680, 520 + y_off), (635, 468 + y_off), (165, 468 + y_off)], fill=(34, 38, 56, 255), outline=silver)
        draw.rounded_rectangle((120, 518 + y_off, 680, 540 + y_off), radius=8, fill=(148, 163, 184, 220))
        draw.rounded_rectangle((335, 488 + y_off, 465, 512 + y_off), radius=4, fill=(18, 20, 32, 255), outline=accent, width=1)

    elif category_slug == 'headphones':
        # Headband arc
        draw.arc((225, 130, 575, 470), start=180, end=360, fill=silver, width=18)
        draw.arc((240, 145, 560, 455), start=190, end=350, fill=accent, width=5)
        # Left & right ear cups
        for x0, x1 in ((205, 295), (505, 595)):
            draw.rounded_rectangle((x0, 315, x1, 510), radius=38, fill=dark_body, outline=silver, width=4)
            draw.rounded_rectangle((x0 + 14, 335, x1 - 14, 490), radius=28, fill=(28, 31, 48, 255), outline=accent, width=2)

    elif category_slug == 'smartwatches':
        # Watch strap
        draw.rounded_rectangle((345, 115, 455, 625), radius=24, fill=(26, 28, 42, 255), outline=(90, 98, 120, 255), width=2)
        # Titanium case + crown
        draw.rounded_rectangle((490, 345, 518, 395), radius=6, fill=silver)
        draw.ellipse((285, 255, 515, 485), fill=dark_body, outline=silver, width=6)
        draw.ellipse((302, 272, 498, 468), fill=screen_bg, outline=accent, width=3)
        # Activity rings
        draw.arc((335, 305, 465, 435), start=-90, end=195, fill=accent, width=12)
        draw.arc((355, 325, 445, 415), start=-90, end=130, fill=silver, width=10)

    elif category_slug == 'tablets':
        draw.rounded_rectangle((175, 185, 625, 520), radius=24, fill=dark_body, outline=silver, width=4)
        draw.rounded_rectangle((193, 203, 607, 502), radius=14, fill=screen_bg)
        draw.ellipse((250, 240, 440, 430), fill=glow_soft)
        # Stylus
        draw.rounded_rectangle((260, 545, 540, 563), radius=9, fill=silver, outline=accent, width=2)

    elif category_slug == 'cameras':
        # Mirrorless body
        draw.rounded_rectangle((195, 235, 605, 515), radius=24, fill=dark_body, outline=silver, width=4)
        draw.rounded_rectangle((320, 190, 480, 240), radius=12, fill=(28, 30, 46, 255), outline=silver, width=3)
        # Multi-ring lens barrel
        draw.ellipse((295, 265, 515, 485), fill=(15, 17, 28, 255), outline=silver, width=5)
        draw.ellipse((325, 295, 485, 455), fill=(10, 12, 20, 255), outline=accent, width=4)
        draw.ellipse((358, 328, 452, 422), fill=glow_soft)
        draw.ellipse((375, 345, 410, 380), fill=(255, 255, 255, 90))

    elif category_slug == 'gaming-accessories':
        # Sleek RGB controller / mechanical deck silhouette
        draw.rounded_rectangle((180, 255, 620, 480), radius=34, fill=dark_body, outline=silver, width=4)
        draw.rounded_rectangle((200, 275, 600, 460), radius=24, fill=screen_bg, outline=accent, width=2)
        for x in range(230, 570, 42):
            for y in range(305, 430, 38):
                draw.rounded_rectangle((x, y, x + 30, y + 26), radius=6, fill=(32, 35, 54, 255), outline=accent, width=1)

    else:  # computer-accessories
        # Thunderbolt dock / ultra hub
        draw.rounded_rectangle((185, 295, 615, 435), radius=26, fill=(28, 32, 48, 255), outline=silver, width=4)
        draw.rounded_rectangle((215, 342, 585, 388), radius=10, fill=(10, 12, 20, 255), outline=accent, width=2)
        for px in (245, 295, 345, 415, 465, 515):
            draw.rounded_rectangle((px, 355, px + 26, 375), radius=4, fill=accent)

    # Top-left ElectroNova badge + bottom caption bar
    font_sm = ImageFont.load_default()
    draw.rounded_rectangle((42, 38, 210, 74), radius=16, fill=(20, 22, 35, 220), outline=(139, 92, 246, 160), width=2)
    draw.text((60, 50), f'{brand.upper()} SERIES', fill=(226, 232, 240, 255), font=font_sm)

    # Crisp product label at bottom
    short_title = title[:42]
    draw.text((48, 720), short_title.upper(), fill=(248, 250, 252, 235), font=font_sm)
    draw.text((48, 742), 'ELECTRONOVA CERTIFIED HARDWARE', fill=(168, 85, 247, 220), font=font_sm)

    buf = BytesIO()
    img.convert('RGB').save(buf, format='PNG', optimize=True)
    return buf.getvalue()


CATEGORIES_DATA = [
    ('Smartphones', 'smartphones', 'Smartphone', 'Flagship 5G phones, computational cameras, and ProMotion OLED displays.', 1),
    ('Laptops', 'laptops', 'Laptop', 'Ultra-thin creator laptops, AI workstations, and desktop-class silicon.', 2),
    ('Headphones', 'headphones', 'Headphones', 'Reference ANC headphones, spatial audio earbuds, and studio monitors.', 3),
    ('Smartwatches', 'smartwatches', 'Watch', 'Titanium fitness wearables, dual-frequency GPS, and health telemetry.', 4),
    ('Tablets', 'tablets', 'Tablet', 'Pro-grade OLED slates with stylus precision for creators and engineers.', 5),
    ('Cameras', 'cameras', 'Camera', 'Full-frame mirrorless bodies, prime glass, and cinema stabilization.', 6),
    ('Gaming accessories', 'gaming-accessories', 'Gamepad2', 'Low-latency wireless mice, Hall-effect keyboards, and pro controllers.', 7),
    ('Computer accessories', 'computer-accessories', 'Monitor', 'Thunderbolt 5 docks, GaN chargers, NVMe enclosures, and 4K webcams.', 8),
]

BRANDS_DATA = [
    'Apple', 'Samsung', 'Sony', 'Dell', 'ASUS', 'Logitech',
    'Keychron', 'Bose', 'Garmin', 'Fujifilm', 'Razer', 'Anker',
]

PRODUCTS_DATA = [
    # 1. Smartphones (4)
    {
        'name': 'Apple iPhone 16 Pro Max 256GB',
        'sku': 'EN-PHN-001',
        'category': 'smartphones',
        'brand': 'Apple',
        'price': '144900.00',
        'discount': '6.00',
        'stock': 18,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': 'Grade 5 titanium flagship with A18 Pro chip and 5x tetraprism telephoto.',
        'desc': 'Engineered from aerospace-grade titanium with a 6.9-inch Super Retina XDR display, Camera Control, 4K120 Dolby Vision capture, and all-day battery life.',
        'specs': {'Display': '6.9" LTPO Super Retina XDR 120Hz', 'Processor': 'Apple A18 Pro (3nm)', 'Storage': '256GB NVMe', 'Camera': '48MP Fusion + 48MP Ultra Wide + 12MP 5x', 'Battery': '4685 mAh, 25W MagSafe'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'Samsung Galaxy S25 Ultra 512GB',
        'sku': 'EN-PHN-002',
        'category': 'smartphones',
        'brand': 'Samsung',
        'price': '134999.00',
        'discount': '8.00',
        'stock': 14,
        'featured': True,
        'trending': True,
        'bestseller': False,
        'short': '200MP Quad Telephoto camera system with integrated S Pen and Galaxy AI.',
        'desc': 'Dynamic AMOLED 2X display with Corning Gorilla Armor 2 anti-reflective glass, Snapdragon 8 Elite processor, and pro-grade RAW photography pipeline.',
        'specs': {'Display': '6.8" QHD+ Dynamic AMOLED 2X 120Hz', 'Processor': 'Snapdragon 8 Elite', 'Storage': '512GB UFS 4.0', 'Camera': '200MP Main + 50MP 5x Periscope', 'Battery': '5000 mAh, 45W Fast Charge'},
        'accent': '#A855F7',
    },
    {
        'name': 'Sony Xperia 1 VI Pro Edition',
        'sku': 'EN-PHN-003',
        'category': 'smartphones',
        'brand': 'Sony',
        'price': '109990.00',
        'discount': '5.00',
        'stock': 4,
        'featured': False,
        'trending': False,
        'bestseller': False,
        'short': 'True optical continuous zoom lens with ZEISS T* coating and 3.5mm Hi-Res jack.',
        'desc': 'Built for mobile cinematographers with Alpha-derived autofocus, 85-170mm true optical telephoto zoom, and full-stage front stereo speakers.',
        'specs': {'Display': '6.5" 120Hz HDR OLED', 'Processor': 'Snapdragon 8 Gen 3', 'Storage': '256GB + microSDXC', 'Audio': '3.5mm Hi-Res DAC + LDAC', 'Battery': '5000 mAh'},
        'accent': '#7C3AED',
    },
    {
        'name': 'Samsung Galaxy Z Fold6 Obsidian 256GB',
        'sku': 'EN-PHN-004',
        'category': 'smartphones',
        'brand': 'Samsung',
        'price': '164999.00',
        'discount': '10.00',
        'stock': 9,
        'featured': True,
        'trending': False,
        'bestseller': True,
        'short': 'Ultra-slim dual-hinge foldable workstation with 7.6-inch QXGA+ canvas.',
        'desc': 'Pocketable multi-window productivity powerhouse featuring IP48 durability, vapor chamber cooling, and desktop-class multitasking.',
        'specs': {'Main Display': '7.6" Dynamic AMOLED 2X 120Hz', 'Cover Display': '6.3" AMOLED 2X', 'RAM': '12GB LPDDR5X', 'Storage': '256GB', 'Protection': 'Armor Aluminum + IP48'},
        'accent': '#C084FC',
    },

    # 2. Laptops (4)
    {
        'name': 'Apple MacBook Pro 14 M4 Max 36GB',
        'sku': 'EN-LPT-001',
        'category': 'laptops',
        'brand': 'Apple',
        'price': '249900.00',
        'discount': '4.00',
        'stock': 11,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': 'Liquid Retina XDR studio workstation with M4 Max 14-core CPU and Thunderbolt 5.',
        'desc': 'Unmatched performance per watt for 3D rendering, local LLM inference, and 8K ProRes editing with up to 18 hours of battery runtime.',
        'specs': {'Chip': 'Apple M4 Max (14C CPU / 32C GPU)', 'Memory': '36GB Unified RAM', 'Storage': '1TB PCIe SSD', 'Display': '14.2" Liquid Retina XDR 1600 nits', 'Ports': '3x Thunderbolt 5, HDMI, SDXC'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'ASUS ROG Zephyrus G16 OLED RTX 4080',
        'sku': 'EN-LPT-002',
        'category': 'laptops',
        'brand': 'ASUS',
        'price': '219990.00',
        'discount': '7.00',
        'stock': 7,
        'featured': True,
        'trending': True,
        'bestseller': False,
        'short': 'CNC aluminum chassis with 240Hz ROG Nebula OLED and GeForce RTX 4080.',
        'desc': 'Precision-milled 1.49cm thin gaming and creator ultrabook featuring tri-fan liquid metal cooling and Pantone-validated OLED contrast.',
        'specs': {'CPU': 'Intel Core Ultra 9 185H', 'GPU': 'NVIDIA RTX 4080 12GB', 'Display': '16" 2.5K OLED 240Hz G-SYNC', 'RAM': '32GB LPDDR5X', 'Storage': '1TB Gen4 NVMe'},
        'accent': '#A855F7',
    },
    {
        'name': 'Dell XPS 16 Graphite Creator Edition',
        'sku': 'EN-LPT-003',
        'category': 'laptops',
        'brand': 'Dell',
        'price': '189990.00',
        'discount': '9.00',
        'stock': 12,
        'featured': False,
        'trending': False,
        'bestseller': True,
        'short': 'Seamless glass haptic trackpad, capacitive touch row, and 4K+ InfinityEdge OLED.',
        'desc': 'Minimalist anodized aluminum workstation combining RTX 4070 graphics with studio-calibrated color accuracy and quad-speaker Waves MaxxAudio.',
        'specs': {'CPU': 'Intel Core Ultra 7 155H', 'GPU': 'NVIDIA RTX 4070 8GB', 'Display': '16.3" 4K+ OLED Touch', 'RAM': '32GB DDR5', 'Storage': '1TB SSD'},
        'accent': '#9333EA',
    },
    {
        'name': 'ASUS Zenbook S 14 OLED AI Ultrabook',
        'sku': 'EN-LPT-004',
        'category': 'laptops',
        'brand': 'ASUS',
        'price': '124990.00',
        'discount': '10.00',
        'stock': 16,
        'featured': False,
        'trending': True,
        'bestseller': False,
        'short': 'Ceraluminum ultra-light 1.2kg Copilot+ laptop with 3K 120Hz OLED.',
        'desc': 'Crafted with tactile ceramic-aluminum lid, 47 TOPS NPU acceleration, whisper-quiet vapor chamber thermals, and all-day 72Wh battery.',
        'specs': {'CPU': 'Intel Core Ultra 7 258V', 'NPU': '47 TOPS AI Engine', 'RAM': '32GB On-Package', 'Storage': '1TB NVMe', 'Weight': '1.20 kg'},
        'accent': '#C084FC',
    },

    # 3. Headphones (4)
    {
        'name': 'Sony WH-1000XM5 Midnight Wireless ANC',
        'sku': 'EN-AUD-001',
        'category': 'headphones',
        'brand': 'Sony',
        'price': '29990.00',
        'discount': '15.00',
        'stock': 28,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': 'Industry-leading 8-microphone noise cancellation with LDAC Hi-Res Wireless.',
        'desc': 'Dual-processor V1 + QN1 acoustic architecture delivers crystal-clear studio warmth, 30-hour battery life, and multipoint Bluetooth 5.2.',
        'specs': {'Drivers': '30mm Carbon Fiber Composite', 'ANC': 'Dual Chip 8-Mic Auto NC Optimizer', 'Codecs': 'LDAC, AAC, SBC', 'Battery': '30 hrs ANC On', 'Weight': '250g'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'Bose QuietComfort Ultra Headphones',
        'sku': 'EN-AUD-002',
        'category': 'headphones',
        'brand': 'Bose',
        'price': '35900.00',
        'discount': '12.00',
        'stock': 20,
        'featured': True,
        'trending': False,
        'bestseller': True,
        'short': 'Spatial Immersive Audio with CustomTune acoustic calibration.',
        'desc': 'Plush lambskin-style cushions, anodized aluminum yoke, and world-class quiet mode tailored in real time to your ear canal geometry.',
        'specs': {'Audio': 'Bose Immersive Spatial Audio', 'Connectivity': 'Bluetooth 5.3 + aptX Adaptive', 'Battery': '24 hrs', 'Charging': 'USB-C Fast Charge', 'Weight': '252g'},
        'accent': '#A855F7',
    },
    {
        'name': 'Apple AirPods Max USB-C Midnight',
        'sku': 'EN-AUD-003',
        'category': 'headphones',
        'brand': 'Apple',
        'price': '59900.00',
        'discount': '5.00',
        'stock': 10,
        'featured': False,
        'trending': True,
        'bestseller': False,
        'short': 'Custom 40mm dynamic driver, stainless steel frame, and lossless USB-C audio.',
        'desc': 'Computational audio powered by dual H1 chips for Adaptive EQ, Personalized Spatial Audio with dynamic head tracking, and Transparency mode.',
        'specs': {'Drivers': '40mm Apple Dynamic', 'Chips': 'Dual Apple H1', 'Port': 'USB-C Lossless & Charge', 'Battery': '20 hrs', 'Materials': 'Anodized Aluminum & Knit Mesh'},
        'accent': '#7C3AED',
    },
    {
        'name': 'Sony WF-1000XM5 Studio ANC Earbuds',
        'sku': 'EN-AUD-004',
        'category': 'headphones',
        'brand': 'Sony',
        'price': '24990.00',
        'discount': '18.00',
        'stock': 34,
        'featured': False,
        'trending': False,
        'bestseller': True,
        'short': 'Dynamic Driver X in-ear monitors with bone-conduction voice pickup.',
        'desc': '25% smaller ergonomic shell with memory foam noise-isolation tips, 24-bit audio processing, and Qi wireless charging case.',
        'specs': {'Drivers': '8.4mm Dynamic Driver X', 'Water Resistance': 'IPX4', 'Battery': '8 hrs + 16 hrs case', 'Codecs': 'LDAC, LC3, AAC', 'Weight': '5.9g per bud'},
        'accent': '#C084FC',
    },

    # 4. Smartwatches (4)
    {
        'name': 'Apple Watch Ultra 2 Black Titanium',
        'sku': 'EN-WCH-001',
        'category': 'smartwatches',
        'brand': 'Apple',
        'price': '89900.00',
        'discount': '5.00',
        'stock': 13,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': '49mm aerospace black titanium case with 3000-nit sapphire display.',
        'desc': 'Built for endurance athletes and divers with dual-frequency L1+L5 GPS, 100m water resistance, siren, and S9 SiP Double Tap gestures.',
        'specs': {'Case': '49mm Satin Black Titanium', 'Display': '3000 nits Always-On OLED', 'GPS': 'Precision Dual-Frequency', 'Battery': '36 hrs (72 hrs Low Power)', 'Water Rating': 'WR100 / EN13319'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'Garmin Fenix 8 AMOLED 47mm Sapphire',
        'sku': 'EN-WCH-002',
        'category': 'smartwatches',
        'brand': 'Garmin',
        'price': '108990.00',
        'discount': '6.00',
        'stock': 3,
        'featured': True,
        'trending': False,
        'bestseller': False,
        'short': 'Multi-sport titanium smartwatch with built-in LED flashlight and 16-day battery.',
        'desc': 'Features leakproof inductive dive buttons, speaker & mic for voice commands, SatIQ multi-band GNSS, and topographic offline maps.',
        'specs': {'Lens': 'Sapphire Crystal', 'Bezel': 'DLC Titanium', 'Battery': 'Up to 16 days', 'Navigation': 'Multi-band GNSS + Topo Maps', 'Sensors': 'Elevate Gen5 HR + ECG'},
        'accent': '#A855F7',
    },
    {
        'name': 'Samsung Galaxy Watch Ultra Titanium Gray',
        'sku': 'EN-WCH-003',
        'category': 'smartwatches',
        'brand': 'Samsung',
        'price': '59999.00',
        'discount': '14.00',
        'stock': 19,
        'featured': False,
        'trending': True,
        'bestseller': False,
        'short': 'Cushion-frame Grade 4 titanium smartwatch with 3nm Exynos W1000.',
        'desc': '10ATM rated extreme-condition wearable with Quick Button, BioActive Sensor for Energy Score, and up to 100 hours in power saving mode.',
        'specs': {'Case': '47mm Grade 4 Titanium', 'Chip': 'Exynos W1000 (3nm 5-core)', 'Brightness': '3000 nits', 'Battery': '590 mAh', 'Durability': '10ATM + MIL-STD-810H'},
        'accent': '#9333EA',
    },
    {
        'name': 'Garmin Epix Pro Gen 2 51mm Slate',
        'sku': 'EN-WCH-004',
        'category': 'smartwatches',
        'brand': 'Garmin',
        'price': '86990.00',
        'discount': '12.00',
        'stock': 8,
        'featured': False,
        'trending': False,
        'bestseller': False,
        'short': 'High-contrast 1.4-inch AMOLED endurance watch with 31-day battery.',
        'desc': 'Training readiness metrics, hill score, endurance score, and integrated variable-intensity LED flashlight for night expeditions.',
        'specs': {'Display': '1.4" AMOLED 454x454', 'Storage': '32GB Maps & Music', 'Battery': 'Up to 31 days', 'Water Rating': '10 ATM', 'Weight': '98g'},
        'accent': '#C084FC',
    },

    # 5. Tablets (4)
    {
        'name': 'Apple iPad Pro 13 M4 Tandem OLED',
        'sku': 'EN-TAB-001',
        'category': 'tablets',
        'brand': 'Apple',
        'price': '129900.00',
        'discount': '5.00',
        'stock': 15,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': '5.1mm ultra-thin Tandem OLED powerhouse powered by Apple M4 silicon.',
        'desc': 'Breakthrough Ultra Retina XDR display with 1600-nit HDR peak, Thunderbolt/USB4 connectivity, and Apple Pencil Pro haptic compatibility.',
        'specs': {'Display': '13" Ultra Retina XDR Tandem OLED', 'Chip': 'Apple M4', 'Storage': '256GB', 'Thickness': '5.1 mm', 'Connectivity': 'Wi-Fi 6E + Thunderbolt 3'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'Samsung Galaxy Tab S10 Ultra 512GB',
        'sku': 'EN-TAB-002',
        'category': 'tablets',
        'brand': 'Samsung',
        'price': '108999.00',
        'discount': '10.00',
        'stock': 10,
        'featured': False,
        'trending': True,
        'bestseller': False,
        'short': '14.6-inch Dynamic AMOLED 2X canvas with bundled low-latency S Pen.',
        'desc': 'Anti-reflection display engineered for outdoor sketching, split-screen DeX productivity, and IP68 water & dust resistance.',
        'specs': {'Display': '14.6" 120Hz Dynamic AMOLED 2X', 'Processor': 'Dimensity 9300+', 'RAM': '12GB', 'Battery': '11200 mAh', 'Included': 'IP68 S Pen'},
        'accent': '#A855F7',
    },
    {
        'name': 'Apple iPad Air 11 M2 Space Gray',
        'sku': 'EN-TAB-003',
        'category': 'tablets',
        'brand': 'Apple',
        'price': '59900.00',
        'discount': '7.00',
        'stock': 22,
        'featured': False,
        'trending': False,
        'bestseller': True,
        'short': 'Landscape 12MP Center Stage camera with M2 neural performance.',
        'desc': 'Portable aluminum slate built for note-taking, vector illustration, and hardware-accelerated ray tracing.',
        'specs': {'Display': '11" Liquid Retina P3', 'Chip': 'Apple M2', 'Storage': '128GB', 'Camera': '12MP Wide + 12MP Landscape Front', 'Audio': 'Landscape Stereo Speakers'},
        'accent': '#7C3AED',
    },
    {
        'name': 'Samsung Galaxy Tab S9 FE+ Graphite',
        'sku': 'EN-TAB-004',
        'category': 'tablets',
        'brand': 'Samsung',
        'price': '46999.00',
        'discount': '15.00',
        'stock': 25,
        'featured': False,
        'trending': False,
        'bestseller': False,
        'short': '12.4-inch 90Hz Vision Booster slate with included S Pen and IP68 shell.',
        'desc': 'All-day study and media companion with dual AKG-tuned speakers, expandable microSD storage, and 45W super-fast charging.',
        'specs': {'Display': '12.4" 90Hz LCD', 'RAM': '8GB', 'Storage': '128GB + microSD', 'Battery': '10090 mAh', 'Protection': 'IP68'},
        'accent': '#C084FC',
    },

    # 6. Cameras (4)
    {
        'name': 'Sony Alpha A7 IV Mirrorless Body',
        'sku': 'EN-CAM-001',
        'category': 'cameras',
        'brand': 'Sony',
        'price': '214990.00',
        'discount': '8.00',
        'stock': 7,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': '33MP full-frame Exmor R CMOS hybrid camera with 4K 60p 10-bit 4:2:2.',
        'desc': 'BIONZ XR processing engine, 759-point real-time eye AF for humans/animals/birds, 5-axis in-body stabilization, and S-Cinetone color science.',
        'specs': {'Sensor': '33MP Full-Frame Exmor R', 'Video': '4K60p 10-bit 4:2:2', 'IBIS': '5.5-Stop 5-Axis', 'AF Points': '759 Phase-Detection', 'Card Slots': 'CFexpress A + SD UHS-II'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'Fujifilm X-T5 Black + XF 16-80mm Kit',
        'sku': 'EN-CAM-002',
        'category': 'cameras',
        'brand': 'Fujifilm',
        'price': '189999.00',
        'discount': '6.00',
        'stock': 6,
        'featured': True,
        'trending': False,
        'bestseller': False,
        'short': '40.2MP X-Trans CMOS 5 HR retro-dial mirrorless kit with 7-stop IBIS.',
        'desc': 'Classic tactile shutter, ISO, and exposure dials paired with 160MP Pixel Shift Multi-Shot, 6.2K30p video, and 19 Film Simulations.',
        'specs': {'Sensor': '40.2MP APS-C X-Trans 5 HR', 'IBIS': 'Up to 7.0 Stops', 'Video': '6.2K30p 4:2:2 10-bit', 'Shutter': '1/180,000s Electronic', 'Lens Included': 'XF 16-80mm F4 R OIS WR'},
        'accent': '#A855F7',
    },
    {
        'name': 'Sony ZV-E10 II Vlogging Kit 16-50mm',
        'sku': 'EN-CAM-003',
        'category': 'cameras',
        'brand': 'Sony',
        'price': '94990.00',
        'discount': '11.00',
        'stock': 14,
        'featured': False,
        'trending': True,
        'bestseller': True,
        'short': '26MP APS-C creator camera with directional 3-capsule mic and Cinematic Vlog.',
        'desc': 'Compact interchangeable-lens powerhouse with NP-FZ100 battery, Product Showcase mode, and Creative Look profiles out of the box.',
        'specs': {'Sensor': '26MP Exmor R APS-C', 'Video': '4K60p 10-bit', 'Mic': 'Intelligent 3-Capsule Directional', 'Battery': 'NP-FZ100 (195 min video)', 'Mount': 'Sony E-Mount'},
        'accent': '#9333EA',
    },
    {
        'name': 'Fujifilm X100VI Charcoal Compact',
        'sku': 'EN-CAM-004',
        'category': 'cameras',
        'brand': 'Fujifilm',
        'price': '159999.00',
        'discount': '0.00',
        'stock': 2,
        'featured': False,
        'trending': True,
        'bestseller': False,
        'short': 'Iconic fixed 23mm F2.0 rangefinder-style street camera with 6-stop IBIS.',
        'desc': 'Hybrid optical/electronic viewfinder, built-in 4-stop ND filter, REALA ACE film simulation, and weather-resistant anodized aluminum top plate.',
        'specs': {'Sensor': '40.2MP X-Trans 5 HR', 'Lens': 'Fujinon 23mm F2.0 II', 'IBIS': '6.0-Stop 5-Axis', 'Viewfinder': 'Hybrid OVF / 3.69M-dot OLED EVF', 'Weight': '521g'},
        'accent': '#C084FC',
    },

    # 7. Gaming accessories (4)
    {
        'name': 'Logitech G PRO X Superlight 2 DEX',
        'sku': 'EN-GAM-001',
        'category': 'gaming-accessories',
        'brand': 'Logitech',
        'price': '15995.00',
        'discount': '12.00',
        'stock': 30,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': '60g asymmetric esports mouse with HERO 2 44K DPI sensor and 8KHz polling.',
        'desc': 'LIGHTFORCE optical-mechanical hybrid switches and zero-additive PTFE feet engineered with championship FPS pros.',
        'specs': {'Sensor': 'HERO 2 (44,000 DPI)', 'Polling Rate': '8000 Hz Wireless', 'Weight': '60g', 'Battery': '95 hrs USB-C', 'Switches': 'LIGHTFORCE Hybrid'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'Keychron Q1 HE Hall-Effect Wireless Keyboard',
        'sku': 'EN-GAM-002',
        'category': 'gaming-accessories',
        'brand': 'Keychron',
        'price': '21999.00',
        'discount': '8.00',
        'stock': 16,
        'featured': True,
        'trending': True,
        'bestseller': False,
        'short': 'Full CNC aluminum 75% magnetic keyboard with Rapid Trigger & 0.2mm actuation.',
        'desc': 'Gateron double-rail magnetic switches, 2.4GHz 1000Hz polling, double-gasket acoustics, and QMK web configurator.',
        'specs': {'Layout': '75% CNC Aluminum', 'Switches': 'Gateron Magnetic Nebula', 'Actuation': '0.2mm - 3.8mm Adjustable', 'Connectivity': '2.4GHz / Bluetooth 5.1 / Wired', 'Keycaps': 'OSA Double-Shot PBT'},
        'accent': '#A855F7',
    },
    {
        'name': 'Razer BlackShark V2 Pro Esports Headset',
        'sku': 'EN-GAM-003',
        'category': 'gaming-accessories',
        'brand': 'Razer',
        'price': '19999.00',
        'discount': '15.00',
        'stock': 21,
        'featured': False,
        'trending': False,
        'bestseller': True,
        'short': 'TriForce Titanium 50mm drivers with HyperClear Super Wideband detachable mic.',
        'desc': 'Pro-tuned FPS audio profiles stored onboard, FlowKnit memory foam cushions, and 70-hour HyperSpeed wireless battery.',
        'specs': {'Drivers': '50mm TriForce Titanium', 'Mic': 'Super Wideband 32kHz', 'Wireless': '2.4GHz HyperSpeed + BT 5.2', 'Battery': '70 hrs', 'Weight': '320g'},
        'accent': '#7C3AED',
    },
    {
        'name': 'Sony DualSense Edge Pro Controller',
        'sku': 'EN-GAM-004',
        'category': 'gaming-accessories',
        'brand': 'Sony',
        'price': '18990.00',
        'discount': '5.00',
        'stock': 19,
        'featured': False,
        'trending': False,
        'bestseller': False,
        'short': 'Customizable PS5/PC controller with replaceable stick modules and back paddles.',
        'desc': 'Adjustable trigger stops, braided lockable USB-C cable, onboard profile switching, and hardshell carrying case.',
        'specs': {'Compatibility': 'PS5 & PC (USB-C / BT)', 'Stick Modules': 'Hot-Swappable', 'Back Buttons': '2 Sets (Half-Dome & Lever)', 'Trigger Stops': '3-Step Mechanical', 'Audio': 'Integrated Mic + 3.5mm'},
        'accent': '#C084FC',
    },

    # 8. Computer accessories (4)
    {
        'name': 'Anker Prime Thunderbolt 5 14-in-1 Dock',
        'sku': 'EN-ACC-001',
        'category': 'computer-accessories',
        'brand': 'Anker',
        'price': '32999.00',
        'discount': '10.00',
        'stock': 17,
        'featured': True,
        'trending': True,
        'bestseller': True,
        'short': '120Gbps bandwidth desktop hub with 140W USB-C PD host charging & dual 8K.',
        'desc': 'Single-cable workstation bridge featuring 2.5GbE Ethernet, UHS-II SD 4.0 reader, 10Gbps USB-A/C ports, and active smart thermal control.',
        'specs': {'Host Port': 'Thunderbolt 5 (140W PD)', 'Bandwidth': 'Up to 120 Gbps', 'Display Support': 'Dual 8K60 or Triple 4K144', 'Networking': '2.5 Gbps RJ45', 'Ports': '14 Total'},
        'accent': '#8B5CF6',
    },
    {
        'name': 'Logitech MX Master 3S Performance Mouse',
        'sku': 'EN-ACC-002',
        'category': 'computer-accessories',
        'brand': 'Logitech',
        'price': '9995.00',
        'discount': '15.00',
        'stock': 42,
        'featured': False,
        'trending': True,
        'bestseller': True,
        'short': 'MagSpeed electromagnetic scroll wheel with 8000 DPI track-on-glass sensor.',
        'desc': 'Quiet-click switches (90% quieter), thumb horizontal scroll wheel, and multi-device Flow switching across 3 computers.',
        'specs': {'Sensor': '8000 DPI Darkfield (Glass)', 'Scroll': 'MagSpeed 1000 lines/sec', 'Connectivity': 'Logi Bolt + Bluetooth', 'Battery': '70 Days USB-C', 'Buttons': '7 Programmable'},
        'accent': '#A855F7',
    },
    {
        'name': 'Anker 250W Prime GaN 6-Port Desktop Charger',
        'sku': 'EN-ACC-003',
        'category': 'computer-accessories',
        'brand': 'Anker',
        'price': '13999.00',
        'discount': '12.00',
        'stock': 26,
        'featured': False,
        'trending': False,
        'bestseller': False,
        'short': '2.26-inch smart LCD power station with dial-controlled dynamic distribution.',
        'desc': 'Charges two 140W/100W laptops simultaneously alongside phones and tablets with ActiveShield 3.0 temperature monitoring.',
        'specs': {'Total Output': '250W Max GaN', 'Ports': '4x USB-C + 2x USB-A', 'Max Single Port': '140W PD 3.1', 'Display': '2.26" Real-Time Wattage LCD', 'Control': 'Rotary Smart Dial'},
        'accent': '#7C3AED',
    },
    {
        'name': 'Logitech MX Brio 4K Ultra HD Webcam',
        'sku': 'EN-ACC-004',
        'category': 'computer-accessories',
        'brand': 'Logitech',
        'price': '18995.00',
        'discount': '10.00',
        'stock': 15,
        'featured': False,
        'trending': False,
        'bestseller': False,
        'short': '8.5MP Sony STARVIS sensor with Show Mode tilt and dual beamforming mics.',
        'desc': 'Anodized low-carbon aluminum chassis with integrated privacy shutter, AI face-exposure balancing, and fine-grained Logi Options+ tuning.',
        'specs': {'Resolution': '4K UHD 30fps / 1080p 60fps', 'Sensor': '8.5MP Sony STARVIS', 'Field of View': '65° / 78° / 90°', 'Mics': 'Dual Beamforming Noise-Reducing', 'Mount': 'Magnetic USB-C'},
        'accent': '#C084FC',
    },
]


class Command(BaseCommand):
    help = 'Seed ElectroNova with 8 categories, 12 brands, 32 electronics products, coupons, users, and sample reviews.'

    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE('Seeding ElectroNova database...'))

        # 1. Owner & Customer Accounts
        owner, created = User.objects.get_or_create(
            email='owner@electronova.store',
            defaults={
                'username': 'electronova_owner',
                'first_name': 'Aarav',
                'last_name': 'Mehta',
                'is_owner': True,
                'is_staff': True,
                'is_superuser': True,
            },
        )
        if created:
            owner.set_password('Owner@12345')
            owner.save()
            CustomerProfile.objects.get_or_create(user=owner, defaults={'phone': '+91 98200 11000'})

        customer, created = User.objects.get_or_create(
            email='customer@electronova.store',
            defaults={
                'username': 'alex_ Mercer',
                'first_name': 'Riya',
                'last_name': 'Kapoor',
                'is_owner': False,
            },
        )
        if created:
            customer.username = 'riya_kapoor'
            customer.set_password('Customer@123')
            customer.save()
            CustomerProfile.objects.get_or_create(
                user=customer,
                defaults={'phone': '+91 98765 43210', 'newsletter_subscribed': True},
            )
            Address.objects.get_or_create(
                user=customer,
                full_name='Riya Kapoor',
                defaults={
                    'phone': '+91 98765 43210',
                    'address_line1': '402 Horizon Towers, Cyber Hub Road',
                    'address_line2': 'DLF Phase 3',
                    'city': 'Gurugram',
                    'state': 'Haryana',
                    'postal_code': '122002',
                    'country': 'India',
                    'is_default': True,
                },
            )

        reviewer2, c2 = User.objects.get_or_create(
            email='vikram.nair@example.com',
            defaults={
                'username': 'vikram_nair',
                'first_name': 'Vikram',
                'last_name': 'Nair',
            },
        )
        if c2:
            reviewer2.set_password('Customer@123')
            reviewer2.save()
            CustomerProfile.objects.get_or_create(user=reviewer2, defaults={'phone': '+91 98111 22334'})

        # 2. Categories & Brands
        cat_map = {}
        for name, slug, icon_name, desc, order in CATEGORIES_DATA:
            cat, _ = Category.objects.update_or_create(
                slug=slug,
                defaults={
                    'name': name,
                    'icon_name': icon_name,
                    'description': desc,
                    'display_order': order,
                    'is_active': True,
                },
            )
            cat_map[slug] = cat

        brand_map = {}
        for bname in BRANDS_DATA:
            brand, _ = Brand.objects.get_or_create(
                name=bname,
                defaults={'description': f'Official {bname} electronics engineered for performance.'},
            )
            brand_map[bname] = brand

        # 3. 32 Products + Generated Local Studio Images
        products_created = []
        for idx, item in enumerate(PRODUCTS_DATA):
            product, p_created = Product.objects.update_or_create(
                sku=item['sku'],
                defaults={
                    'name': item['name'],
                    'category': cat_map[item['category']],
                    'brand': brand_map[item['brand']],
                    'short_description': item['short'],
                    'description': item['desc'],
                    'price': Decimal(item['price']),
                    'discount_percent': Decimal(item['discount']),
                    'stock_quantity': item['stock'],
                    'low_stock_threshold': 5,
                    'specifications': item['specs'],
                    'is_featured': item['featured'],
                    'is_trending': item['trending'],
                    'is_bestseller': item['bestseller'],
                    'is_active': True,
                    'sold_count': 18 + (idx * 3) % 45,
                },
            )
            if p_created:
                InventoryTransaction.objects.create(
                    product=product,
                    transaction_type=InventoryTransaction.TYPE_RESTOCK,
                    quantity_change=item['stock'],
                    previous_stock=0,
                    new_stock=item['stock'],
                    note='Initial ElectroNova catalog stock',
                    created_by=owner,
                )

            if not product.images.exists():
                for angle in (0, 1):
                    png_bytes = _render_studio_product_png(
                        title=item['name'],
                        brand=item['brand'],
                        category_slug=item['category'],
                        accent_hex=item['accent'],
                        angle=angle,
                    )
                    filename = f"{item['sku'].lower()}-v{angle + 1}.png"
                    img_obj = ProductImage(
                        product=product,
                        alt_text=f"{item['name']} studio view {angle + 1}",
                        is_primary=(angle == 0),
                        display_order=angle,
                    )
                    img_obj.image.save(filename, ContentFile(png_bytes), save=True)
            products_created.append(product)

        # 4. Coupons
        now = timezone.now()
        Coupon.objects.update_or_create(
            code='NOVA10',
            defaults={
                'description': '10% off storewide (up to ₹5,000)',
                'discount_type': Coupon.TYPE_PERCENT,
                'discount_value': Decimal('10.00'),
                'min_order_amount': Decimal('5000.00'),
                'max_discount_amount': Decimal('5000.00'),
                'valid_from': now - timedelta(days=5),
                'valid_until': now + timedelta(days=180),
                'usage_limit': 500,
                'is_active': True,
            },
        )
        Coupon.objects.update_or_create(
            code='TECH2500',
            defaults={
                'description': 'Flat ₹2,500 off on orders above ₹40,000',
                'discount_type': Coupon.TYPE_FIXED,
                'discount_value': Decimal('2500.00'),
                'min_order_amount': Decimal('40000.00'),
                'valid_from': now - timedelta(days=5),
                'valid_until': now + timedelta(days=180),
                'usage_limit': 300,
                'is_active': True,
            },
        )
        Coupon.objects.update_or_create(
            code='WELCOME500',
            defaults={
                'description': 'Flat ₹500 off on orders above ₹4,999',
                'discount_type': Coupon.TYPE_FIXED,
                'discount_value': Decimal('500.00'),
                'min_order_amount': Decimal('4999.00'),
                'valid_from': now - timedelta(days=5),
                'valid_until': now + timedelta(days=180),
                'usage_limit': 1000,
                'is_active': True,
            },
        )

        # 5. Sample Customer Reviews
        sample_reviews = [
            (0, customer, 5, 'Unmatched titanium build and 5x lens clarity', 'Upgraded from an older Pro model and the 4K120 workflow plus battery endurance are remarkable.'),
            (4, reviewer2, 5, 'Zero fan noise even on heavy 3D renders', 'M4 Max chews through Blender scenes and Docker builds effortlessly. Liquid Retina XDR is pure perfection.'),
            (8, customer, 5, 'Absolute silence on flights and metro commutes', 'ANC blocks engine rumble completely and multipoint switching between my MacBook and phone is instant.'),
            (12, reviewer2, 5, 'Rugged precision with 3000-nit visibility', 'Dual-frequency GPS locks instantly under dense tree cover and the black titanium finish still looks pristine.'),
            (24, customer, 5, '60g featherweight esports weapon', 'Tracking precision at 8KHz polling feels telepathic. Battery easily lasts over a week of ranked matches.'),
            (28, reviewer2, 4, 'Single-cable desk nirvana', 'Replaced four messy adapters with one Thunderbolt 5 link driving dual 4K displays at 140W charging.'),
        ]
        for prod_idx, author, rating, title, comment in sample_reviews:
            prod = products_created[prod_idx]
            Review.objects.get_or_create(
                product=prod,
                user=author,
                defaults={
                    'rating': rating,
                    'title': title,
                    'comment': comment,
                    'is_verified_purchase': True,
                },
            )
            recalculate_product_rating(prod)

        # Set baseline ratings for remaining products cleanly if they have 0 reviews
        for idx, prod in enumerate(products_created):
            if prod.review_count == 0:
                Review.objects.get_or_create(
                    product=prod,
                    user=reviewer2 if idx % 2 == 0 else customer,
                    defaults={
                        'rating': 5 if idx % 3 != 0 else 4,
                        'title': 'Premium build quality & fast dispatch',
                        'comment': f'Genuine {prod.brand.name} packaging, razor-sharp finish, and performs exactly as specified.',
                        'is_verified_purchase': True,
                    },
                )
                recalculate_product_rating(prod)

        # 6. Seed 2 historical paid orders so Owner Dashboard analytics are populated
        if not Order.objects.exists():
            p_phone = products_created[0]
            p_head = products_created[8]
            subtotal1 = p_phone.discounted_price + p_head.discounted_price
            order1 = Order.objects.create(
                order_number='EN-SEED-100001',
                user=customer,
                shipping_full_name='Riya Kapoor',
                shipping_phone='+91 98765 43210',
                shipping_email='customer@electronova.store',
                shipping_address_line1='402 Horizon Towers, Cyber Hub Road',
                shipping_city='Gurugram',
                shipping_state='Haryana',
                shipping_postal_code='122002',
                shipping_country='India',
                subtotal=subtotal1,
                discount_amount=Decimal('0.00'),
                shipping_charge=Decimal('0.00'),
                total_amount=subtotal1,
                status=Order.STATUS_DELIVERED,
                payment_status=Order.PAYMENT_PAID,
                inventory_deducted=True,
                tracking_number='BLUEDART-8891204',
                carrier='BlueDart Express',
            )
            OrderItem.objects.create(
                order=order1,
                product=p_phone,
                product_name=p_phone.name,
                product_sku=p_phone.sku,
                unit_price=p_phone.price,
                discount_percent=p_phone.discount_percent,
                final_unit_price=p_phone.discounted_price,
                quantity=1,
                line_total=p_phone.discounted_price,
            )
            OrderItem.objects.create(
                order=order1,
                product=p_head,
                product_name=p_head.name,
                product_sku=p_head.sku,
                unit_price=p_head.price,
                discount_percent=p_head.discount_percent,
                final_unit_price=p_head.discounted_price,
                quantity=1,
                line_total=p_head.discounted_price,
            )
            Payment.objects.create(
                order=order1,
                user=customer,
                provider='RAZORPAY',
                razorpay_order_id='order_seed_100001',
                razorpay_payment_id='pay_seed_100001',
                amount=subtotal1,
                currency='INR',
                status=Payment.STATUS_CAPTURED,
                verified_at=timezone.now() - timedelta(days=3),
            )
            Order.objects.filter(pk=order1.pk).update(created_at=timezone.now() - timedelta(days=3))

            p_laptop = products_created[4]
            order2 = Order.objects.create(
                order_number='EN-SEED-100002',
                user=reviewer2,
                shipping_full_name='Vikram Nair',
                shipping_phone='+91 98111 22334',
                shipping_email='vikram.nair@example.com',
                shipping_address_line1='19 Indiranagar 100 Feet Road',
                shipping_city='Bengaluru',
                shipping_state='Karnataka',
                shipping_postal_code='560038',
                shipping_country='India',
                subtotal=p_laptop.discounted_price,
                discount_amount=Decimal('2500.00'),
                shipping_charge=Decimal('0.00'),
                total_amount=p_laptop.discounted_price - Decimal('2500.00'),
                coupon_code='TECH2500',
                status=Order.STATUS_SHIPPED,
                payment_status=Order.PAYMENT_PAID,
                inventory_deducted=True,
                tracking_number='DELHIVERY-440219',
                carrier='Delhivery Air',
            )
            OrderItem.objects.create(
                order=order2,
                product=p_laptop,
                product_name=p_laptop.name,
                product_sku=p_laptop.sku,
                unit_price=p_laptop.price,
                discount_percent=p_laptop.discount_percent,
                final_unit_price=p_laptop.discounted_price,
                quantity=1,
                line_total=p_laptop.discounted_price,
            )
            Payment.objects.create(
                order=order2,
                user=reviewer2,
                provider='RAZORPAY',
                razorpay_order_id='order_seed_100002',
                razorpay_payment_id='pay_seed_100002',
                amount=order2.total_amount,
                currency='INR',
                status=Payment.STATUS_CAPTURED,
                verified_at=timezone.now() - timedelta(days=1),
            )
            Order.objects.filter(pk=order2.pk).update(created_at=timezone.now() - timedelta(days=1))

        # 7. Product Variants for flagship SKUs
        variant_specs = [
            (products_created[0], [
                ('256GB / Black Titanium', 'EN-PHN-001-256B', '#18181B', Decimal('0.00'), 10),
                ('512GB / Natural Titanium', 'EN-PHN-001-512N', '#9CA3AF', Decimal('20000.00'), 8),
                ('1TB / Desert Titanium', 'EN-PHN-001-1TBD', '#A855F7', Decimal('40000.00'), 5),
            ]),
            (products_created[4], [
                ('36GB / 1TB SSD / Space Black', 'EN-LPT-001-36G', '#111827', Decimal('0.00'), 7),
                ('64GB / 2TB SSD / Silver', 'EN-LPT-001-64G', '#CBD5E1', Decimal('55000.00'), 4),
            ]),
            (products_created[8], [
                ('Midnight Black', 'EN-AUD-001-BLK', '#0F172A', Decimal('0.00'), 18),
                ('Platinum Silver', 'EN-AUD-001-SLV', '#E2E8F0', Decimal('0.00'), 10),
            ]),
        ]
        for prod, vlist in variant_specs:
            for vname, vsku, vhex, vdelta, vstock in vlist:
                ProductVariant.objects.get_or_create(
                    sku=vsku,
                    defaults={
                        'product': prod,
                        'name': vname,
                        'color_hex': vhex,
                        'price_delta': vdelta,
                        'stock_quantity': vstock,
                    },
                )

        # 8. Curated Product Bundles
        bundle1, _ = ProductBundle.objects.get_or_create(
            slug='creator-studio-pro-bundle',
            defaults={
                'name': 'Creator Studio Pro Bundle',
                'description': 'MacBook Pro M4 Max paired with Anker Thunderbolt 5 Dock & Sony WH-1000XM5 ANC Headphones.',
                'bundle_discount_percent': Decimal('12.00'),
                'is_active': True,
            },
        )
        for p_item in (products_created[4], products_created[8], products_created[28]):
            ProductBundleItem.objects.get_or_create(bundle=bundle1, product=p_item, defaults={'quantity': 1})

        bundle2, _ = ProductBundle.objects.get_or_create(
            slug='esports-competitive-kit',
            defaults={
                'name': 'Esports Competitive Precision Kit',
                'description': 'Logitech G PRO X Superlight 2 DEX, Keychron Q1 HE Hall-Effect Keyboard & Razer BlackShark V2 Pro.',
                'bundle_discount_percent': Decimal('10.00'),
                'is_active': True,
            },
        )
        for p_item in (products_created[24], products_created[25], products_created[26]):
            ProductBundleItem.objects.get_or_create(bundle=bundle2, product=p_item, defaults={'quantity': 1})

        # 9. Sample Customer Q&A
        q1, q1_created = ProductQuestion.objects.get_or_create(
            product=products_created[0],
            user=customer,
            question='Does this come with an official Apple India warranty and GST invoice?',
        )
        if q1_created:
            ProductAnswer.objects.create(
                question=q1,
                user=owner,
                answer='Yes! Every ElectroNova unit is sealed Indian retail stock with 1-year official warranty and an instant downloadable GST PDF invoice.',
                is_official=True,
            )

        q2, q2_created = ProductQuestion.objects.get_or_create(
            product=products_created[4],
            user=reviewer2,
            question='Can the Thunderbolt 5 ports drive dual 4K 144Hz monitors simultaneously?',
        )
        if q2_created:
            ProductAnswer.objects.create(
                question=q2,
                user=owner,
                answer='Yes, the M4 Max Thunderbolt 5 controller natively supports up to four external displays including dual 6K/4K high-refresh monitors.',
                is_official=True,
            )

        # 10. Cost prices for Profit/Margin BI + 1 Pre-order flagship SKU
        for prod in products_created:
            if prod.cost_price <= 0:
                prod.cost_price = (prod.price * Decimal('0.70')).quantize(Decimal('0.01'))
                prod.save(update_fields=['cost_price'])
        if len(products_created) > 15:
            preorder_sku = products_created[15]
            preorder_sku.is_preorder = True
            preorder_sku.release_date = (timezone.now() + timedelta(days=14)).date()
            preorder_sku.save(update_fields=['is_preorder', 'release_date'])

        # 11. Engagement: DeliveryZones, Loyalty, ReferralCode, Sample GiftCard & Notification
        from engagement.models import (
            DeliveryZone,
            GiftCard,
            GiftCardTransaction,
            LoyaltyAccount,
            LoyaltyTransaction,
            Notification,
            ReferralCode,
        )
        from operations.models import Supplier, Warehouse, WarehouseStock
        from orders.models import ShipmentEvent

        zones = [
            ('560', 'Bengaluru', 'Karnataka', 2, True, True),
            ('400', 'Mumbai', 'Maharashtra', 2, True, True),
            ('110', 'New Delhi', 'Delhi', 2, True, True),
            ('122', 'Gurugram', 'Haryana', 2, True, True),
            ('500', 'Hyderabad', 'Telangana', 3, True, True),
            ('600', 'Chennai', 'Tamil Nadu', 3, True, True),
            ('411', 'Pune', 'Maharashtra', 3, True, True),
            ('700', 'Kolkata', 'West Bengal', 4, False, True),
        ]
        for prefix, city, state, days, exp, cod in zones:
            DeliveryZone.objects.get_or_create(
                pin_prefix=prefix,
                defaults={'city': city, 'state': state, 'estimated_days': days, 'express_available': exp, 'cod_available': cod},
            )

        for usr, pts in ((customer, 1250), (reviewer2, 500), (owner, 1000)):
            lacc, l_created = LoyaltyAccount.objects.get_or_create(
                user=usr, defaults={'points_balance': pts, 'lifetime_earned': pts}
            )
            if l_created:
                LoyaltyTransaction.objects.create(
                    account=lacc,
                    points_delta=pts,
                    tx_type=LoyaltyTransaction.TYPE_ADJUST,
                    reference='WELCOME-SEED',
                    note='ElectroNova Insider starting reward points',
                )
            ReferralCode.objects.get_or_create(user=usr)

        gc, gc_created = GiftCard.objects.get_or_create(
            code='EN-GIFT-DEMO2026',
            defaults={
                'purchaser': owner,
                'recipient_email': customer.email,
                'initial_balance': Decimal('2000.00'),
                'current_balance': Decimal('2000.00'),
                'message': 'Welcome to ElectroNova Insider Hardware!',
                'expires_at': timezone.now() + timedelta(days=365),
            },
        )
        if gc_created:
            GiftCardTransaction.objects.create(gift_card=gc, amount=Decimal('2000.00'), tx_type='ISSUE')

        Notification.objects.get_or_create(
            user=customer,
            title='Welcome to ElectroNova Rewards!',
            defaults={
                'message': 'You have 1,250 loyalty points and a ₹2,000 digital gift card (EN-GIFT-DEMO2026).',
                'category': 'LOYALTY',
                'link': '/dashboard',
            },
        )

        # 12. Operations: Warehouses & Suppliers
        wh_blr, _ = Warehouse.objects.get_or_create(
            code='BLR-HUB-01', defaults={'name': 'Bengaluru Central Fulfillment', 'city': 'Bengaluru', 'is_primary': True}
        )
        Warehouse.objects.get_or_create(
            code='DEL-HUB-02', defaults={'name': 'Delhi NCR North Hub', 'city': 'Gurugram', 'is_primary': False}
        )
        for prod in products_created[:10]:
            WarehouseStock.objects.get_or_create(warehouse=wh_blr, product=prod, defaults={'quantity': prod.stock_quantity})

        Supplier.objects.get_or_create(
            name='Ingram Micro India Tech Distributors',
            defaults={
                'contact_person': 'Suresh Iyer',
                'email': 'procurement@ingram-demo.in',
                'phone': '+91 80 4001 9900',
                'gstin': '29AABCI1234F1Z5',
                'address': 'Whitefield Industrial Area, Bengaluru',
                'lead_time_days': 4,
            },
        )
        Supplier.objects.get_or_create(
            name='Redington Flagship Hardware Supply',
            defaults={
                'contact_person': 'Ananya Rao',
                'email': 'orders@redington-demo.in',
                'phone': '+91 44 4224 3300',
                'gstin': '33AABCR5678G1Z2',
                'address': 'Guindy Tech Park, Chennai',
                'lead_time_days': 5,
            },
        )

        for ord_obj in Order.objects.all():
            ShipmentEvent.objects.get_or_create(
                order=ord_obj,
                status=ord_obj.status,
                defaults={'location': 'Bengaluru Hub', 'description': f'Order {ord_obj.get_status_display()}'},
            )

        self.stdout.write(
            self.style.SUCCESS(
                f'Successfully seeded {Category.objects.count()} categories, '
                f'{Brand.objects.count()} brands, {Product.objects.count()} products, '
                f'{Coupon.objects.count()} coupons, and {Review.objects.count()} reviews.'
            )
        )
