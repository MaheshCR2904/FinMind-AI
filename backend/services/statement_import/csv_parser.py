"""CSV bank statement parser supporting multiple Indian and generic bank CSV layouts."""

import csv
import io

from .statement_normalizer import parse_flexible_date, parse_positive_amount

BANK_FORMATS = {'auto', 'hdfc', 'icici', 'sbi', 'axis', 'generic'}


def _find_col(headers_lower, candidates):
    for cand in candidates:
        for idx, h in enumerate(headers_lower):
            if cand == h or cand in h:
                return idx
    return None


def parse_csv_statement(file_bytes, bank_format='auto', max_rows=1000):
    """
    Parse CSV statement bytes into structured candidate rows + row-level error_report.
    Supports split Debit/Credit columns as well as single Amount + Type columns.
    """
    fmt = str(bank_format or 'auto').strip().lower()
    if fmt not in BANK_FORMATS:
        fmt = 'auto'

    try:
        text = file_bytes.decode('utf-8-sig')
    except UnicodeDecodeError:
        text = file_bytes.decode('latin-1', errors='replace')

    lines = [ln for ln in text.splitlines() if ln.strip()]
    if not lines:
        return [], [{'row_number': 0, 'error': 'CSV file is empty.'}], {'detected_format': fmt, 'row_count': 0}

    reader = list(csv.reader(io.StringIO('\n'.join(lines))))
    if not reader:
        return [], [{'row_number': 0, 'error': 'Could not read CSV rows.'}], {'detected_format': fmt, 'row_count': 0}

    # Find header row within first 10 lines
    header_idx = 0
    for idx, row in enumerate(reader[:10]):
        joined = ' '.join(str(c).lower() for c in row)
        if 'date' in joined and any(k in joined for k in ('amount', 'debit', 'withdrawal', 'credit', 'deposit', 'narration', 'description', 'particulars', 'title')):
            header_idx = idx
            break

    headers = [str(c).strip() for c in reader[header_idx]]
    headers_lower = [h.lower() for h in headers]

    date_col = _find_col(headers_lower, ['transaction date', 'txn date', 'value date', 'date'])
    desc_col = _find_col(headers_lower, ['narration', 'description', 'particulars', 'transaction remarks', 'title', 'details', 'merchant'])
    debit_col = _find_col(headers_lower, ['withdrawal', 'debit', 'dr amount', 'dr'])
    credit_col = _find_col(headers_lower, ['deposit', 'credit', 'cr amount', 'cr'])
    amt_col = _find_col(headers_lower, ['amount', 'txn amount'])
    type_col = _find_col(headers_lower, ['type', 'dr/cr', 'cr/dr'])
    cat_col = _find_col(headers_lower, ['category'])
    ref_col = _find_col(headers_lower, ['chq./ref.no.', 'ref no', 'reference', 'utr'])
    bal_col = _find_col(headers_lower, ['closing balance', 'balance'])

    # Fallback positional layout for headerless generic CSV: Date,Title,Category,Type,Amount
    has_header = date_col is not None or desc_col is not None
    data_start = header_idx + 1 if has_header else 0
    if not has_header:
        date_col, desc_col, cat_col, type_col, amt_col = 0, 1, 2, 3, 4

    parsed_rows = []
    errors = []

    for row_num, cols in enumerate(reader[data_start : data_start + max_rows], start=data_start + 1):
        if not any(str(c).strip() for c in cols):
            continue

        def _get(idx):
            return cols[idx].strip() if idx is not None and idx < len(cols) else ''

        raw_date = _get(date_col)
        norm_date = parse_flexible_date(raw_date)
        desc = _get(desc_col)

        if not norm_date:
            errors.append({'row_number': row_num, 'raw': ','.join(cols)[:160], 'error': f'Invalid or unrecognized date "{raw_date}".'})
            continue
        if not desc:
            errors.append({'row_number': row_num, 'raw': ','.join(cols)[:160], 'error': 'Missing transaction description/narration.'})
            continue

        debit_val = parse_positive_amount(_get(debit_col))
        credit_val = parse_positive_amount(_get(credit_col))
        single_amt = parse_positive_amount(_get(amt_col))
        raw_type = _get(type_col).lower()

        if debit_val and not credit_val:
            amount = debit_val
            tx_type = 'expense'
        elif credit_val and not debit_val:
            amount = credit_val
            tx_type = 'income'
        elif single_amt:
            amount = single_amt
            tx_type = 'income' if any(k in raw_type for k in ('cr', 'credit', 'income', 'dep')) else 'expense'
        else:
            errors.append({'row_number': row_num, 'raw': ','.join(cols)[:160], 'error': 'Missing or non-positive debit/credit/amount value.'})
            continue

        parsed_rows.append({
            'row_number': row_num,
            'date': norm_date,
            'description': desc,
            'amount': amount,
            'type': tx_type,
            'explicit_category': _get(cat_col) or None,
            'transaction_reference': _get(ref_col),
            'balance': parse_positive_amount(_get(bal_col)),
            'parse_confidence': 0.94,
        })

    return parsed_rows, errors, {'detected_format': fmt, 'row_count': len(parsed_rows) + len(errors)}
