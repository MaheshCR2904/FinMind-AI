"""PDF bank statement parser powered by pypdf text extraction."""

import io
import re

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from .statement_normalizer import parse_flexible_date, parse_positive_amount

DATE_PREFIX_RE = re.compile(
    r'^(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{2,4}|\d{2}[-\s][A-Za-z]{3}[-\s]\d{4})\s+(.+)$'
)
THREE_COL_AMOUNTS_RE = re.compile(
    r'^(.*?)\s+([₹$]?\s*\d[\d,]*(?:\.\d{1,2})?|-)\s+([₹$]?\s*\d[\d,]*(?:\.\d{1,2})?|-)\s+([₹$]?\s*\d[\d,]*(?:\.\d{1,2})?)\s*$'
)
TRAILING_AMOUNTS_RE = re.compile(
    r'^(.*?)\s+(?:(CR|DR)\s+)?([₹$]?\s*\d[\d,]*(?:\.\d{1,2})?)\s*(CR|DR)?(?:\s+([₹$]?\s*\d[\d,]*(?:\.\d{1,2})?))?\s*$',
    re.IGNORECASE,
)


def _extract_amount_columns(rest):
    """Extract (desc, amount, tx_type, balance, parse_confidence) from trailing numeric columns."""
    three_col = THREE_COL_AMOUNTS_RE.match(rest)
    if three_col:
        desc = three_col.group(1).strip(' -|')
        debit = parse_positive_amount(three_col.group(2)) if three_col.group(2) != '-' else None
        credit = parse_positive_amount(three_col.group(3)) if three_col.group(3) != '-' else None
        bal = parse_positive_amount(three_col.group(4))
        if desc and ((debit and not credit) or (credit and not debit)):
            if credit:
                return desc, credit, 'income', bal, 0.90
            return desc, debit, 'expense', bal, 0.90

    amt_match = TRAILING_AMOUNTS_RE.match(rest)
    if not amt_match:
        return None

    desc = amt_match.group(1).strip(' -|')
    flag_before = (amt_match.group(2) or '').upper()
    amt_raw = amt_match.group(3)
    flag_after = (amt_match.group(4) or '').upper()
    trailing_bal = amt_match.group(5)

    amount = parse_positive_amount(amt_raw)
    if not amount or not desc:
        return 'INVALID'

    marker = flag_after or flag_before
    desc_lower = desc.lower()
    if marker == 'CR' or any(k in desc_lower for k in ('salary', 'credit', 'refund', 'dividend', 'interest received', 'cashback')):
        tx_type = 'income'
        parse_conf = 0.88 if marker == 'CR' else 0.72
    elif marker == 'DR':
        tx_type = 'expense'
        parse_conf = 0.90
    else:
        tx_type = 'expense'
        parse_conf = 0.63  # Needs user verification when Dr/Cr marker is omitted

    bal = parse_positive_amount(trailing_bal) if trailing_bal else None
    return desc, amount, tx_type, bal, parse_conf


def parse_pdf_statement(file_bytes, bank_format='auto', max_pages=40):
    """
    Safely validate and extract statement transactions from a PDF byte buffer.
    Never executes embedded scripts; flags unparseable date lines in error_report.
    """
    if not file_bytes or not file_bytes[:5].startswith(b'%PDF-'):
        return [], [{'row_number': 0, 'error': 'Invalid PDF signature. File is not a valid PDF document.'}], {'pages_read': 0}

    try:
        reader = PdfReader(io.BytesIO(file_bytes), strict=False)
        if reader.is_encrypted:
            return [], [{'row_number': 0, 'error': 'Password-protected PDFs are not supported. Export an unlocked PDF or CSV statement.'}], {'pages_read': 0}
    except (PdfReadError, Exception) as exc:
        return [], [{'row_number': 0, 'error': f'Could not parse PDF document ({type(exc).__name__}).'}], {'pages_read': 0}

    pages_to_read = min(len(reader.pages), max_pages)
    parsed_rows = []
    errors = []
    line_num = 0

    for page_idx in range(pages_to_read):
        text = reader.pages[page_idx].extract_text() or ''
        for raw_line in text.splitlines():
            line_num += 1
            line = re.sub(r'\s+', ' ', raw_line).strip()
            if not line:
                continue

            date_match = DATE_PREFIX_RE.match(line)
            if not date_match:
                continue

            raw_date, rest = date_match.group(1), date_match.group(2).strip()
            norm_date = parse_flexible_date(raw_date)
            if not norm_date:
                errors.append({'row_number': line_num, 'raw': line[:160], 'error': f'Invalid date "{raw_date}".'})
                continue

            extracted = _extract_amount_columns(rest)
            if extracted is None:
                errors.append({'row_number': line_num, 'raw': line[:160], 'error': 'Could not extract narration and transaction amount.'})
                continue
            if extracted == 'INVALID':
                errors.append({'row_number': line_num, 'raw': line[:160], 'error': 'Incomplete description or non-positive amount.'})
                continue

            desc, amount, tx_type, bal, parse_conf = extracted

            parsed_rows.append({
                'row_number': line_num,
                'date': norm_date,
                'description': desc,
                'amount': amount,
                'type': tx_type,
                'explicit_category': None,
                'transaction_reference': '',
                'balance': bal,
                'parse_confidence': parse_conf,
            })

    return parsed_rows, errors, {'detected_format': str(bank_format or 'auto'), 'pages_read': pages_to_read}
