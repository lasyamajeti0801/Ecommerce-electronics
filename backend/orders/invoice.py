from io import BytesIO
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle


def build_invoice_pdf(order) -> bytes:
    """Generate a clean PDF invoice for an ElectroNova order."""
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'InvoiceTitle',
        parent=styles['Heading1'],
        fontSize=20,
        textColor=colors.HexColor('#6D28D9'),
        spaceAfter=4,
    )
    muted_style = ParagraphStyle(
        'Muted',
        parent=styles['Normal'],
        fontSize=9,
        textColor=colors.HexColor('#475569'),
    )
    normal_style = ParagraphStyle(
        'Body',
        parent=styles['Normal'],
        fontSize=10,
        textColor=colors.HexColor('#0F172A'),
    )

    elements = []
    elements.append(Paragraph('ELECTRONOVA', title_style))
    elements.append(Paragraph('Premium Electronics Flagship Store | Tax & Order Invoice', muted_style))
    elements.append(Spacer(1, 10))

    meta_data = [
        ['Invoice / Order #:', order.order_number, 'Order Date:', order.created_at.strftime('%d %b %Y, %I:%M %p')],
        ['Order Status:', order.get_status_display(), 'Payment Status:', order.get_payment_status_display()],
    ]
    meta_table = Table(meta_data, colWidths=[35 * mm, 55 * mm, 35 * mm, 48 * mm])
    meta_table.setStyle(
        TableStyle([
            ('FONTSIZE', (0, 0), (-1, -1), 9),
            ('FONTNAME', (0, 0), (0, -1), 'Helvetica-Bold'),
            ('FONTNAME', (2, 0), (2, -1), 'Helvetica-Bold'),
            ('TEXTCOLOR', (0, 0), (-1, -1), colors.HexColor('#1E293B')),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 5),
        ])
    )
    elements.append(meta_table)
    elements.append(Spacer(1, 10))

    address_lines = [
        f'<b>Billed & Shipped To:</b> {order.shipping_full_name}',
        f'Email: {order.shipping_email} | Phone: {order.shipping_phone}',
        f'{order.shipping_address_line1}' + (f', {order.shipping_address_line2}' if order.shipping_address_line2 else ''),
        f'{order.shipping_city}, {order.shipping_state} - {order.shipping_postal_code}, {order.shipping_country}',
    ]
    elements.append(Paragraph('<br/>'.join(address_lines), normal_style))
    elements.append(Spacer(1, 14))

    item_rows = [['Item', 'SKU', 'Unit Price', 'Qty', 'Total']]
    for item in order.items.all():
        item_rows.append([
            Paragraph(item.product_name, normal_style),
            item.product_sku,
            f'INR {item.final_unit_price:,.2f}',
            str(item.quantity),
            f'INR {item.line_total:,.2f}',
        ])

    items_table = Table(item_rows, colWidths=[72 * mm, 28 * mm, 30 * mm, 14 * mm, 30 * mm])
    items_table.setStyle(
        TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#0F172A')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, -1), 9),
            ('ALIGN', (2, 0), (-1, -1), 'RIGHT'),
            ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#CBD5E1')),
            ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#F8FAFC')]),
            ('TOPPADDING', (0, 0), (-1, -1), 6),
            ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
        ])
    )
    elements.append(items_table)
    elements.append(Spacer(1, 12))

    totals_rows = [
        ['Subtotal:', f'INR {order.subtotal:,.2f}'],
        ['Discount' + (f' ({order.coupon_code})' if order.coupon_code else '') + ':', f'- INR {order.discount_amount:,.2f}'],
        ['Shipping:', f'INR {order.shipping_charge:,.2f}'],
        ['Grand Total:', f'INR {order.total_amount:,.2f}'],
    ]
    totals_table = Table(totals_rows, colWidths=[134 * mm, 40 * mm])
    totals_table.setStyle(
        TableStyle([
            ('ALIGN', (0, 0), (-1, -1), 'RIGHT'),
            ('FONTSIZE', (0, 0), (-1, -1), 10),
            ('FONTNAME', (0, -1), (-1, -1), 'Helvetica-Bold'),
            ('TEXTCOLOR', (0, -1), (-1, -1), colors.HexColor('#6D28D9')),
            ('LINEABOVE', (0, -1), (-1, -1), 1, colors.HexColor('#94A3B8')),
            ('TOPPADDING', (0, 0), (-1, -1), 4),
        ])
    )
    elements.append(totals_table)
    elements.append(Spacer(1, 18))
    elements.append(Paragraph('Thank you for shopping with ElectroNova. Support: support@electronova.store', muted_style))

    doc.build(elements)
    pdf_bytes = buffer.getvalue()
    buffer.close()
    return pdf_bytes
