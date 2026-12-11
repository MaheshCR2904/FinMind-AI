import calendar
import csv
import io
from datetime import date, datetime, timedelta, timezone

from fpdf import FPDF
from fpdf.enums import XPos, YPos
from pymongo import DESCENDING

from database.mongodb import get_db
from middleware.auth_middleware import parse_object_id
from services.ai_analyzer_service import _round_num
from services.analytics_service import (
    fetch_filtered_transactions,
    get_analytics_overview,
    get_category_breakdown,
    get_income_expenses_series,
    validate_date_range,
)

VALID_REPORT_TYPES = {'weekly', 'monthly', 'quarterly', 'yearly', 'custom'}


def utc_now():
    return datetime.now(timezone.utc)


def _ascii_money(amount, currency='INR'):
    val = _round_num(amount)
    return f'{currency} {val:,}'


def _resolve_report_bounds(report_type, start_date=None, end_date=None, month=None, reference_date=None):
    if report_type not in VALID_REPORT_TYPES:
        return None, None, None, 'report_type must be weekly, monthly, quarterly, yearly, or custom.'

    if report_type == 'custom':
        if not start_date or not end_date:
            return None, None, None, 'Custom reports require both start_date and end_date.'
        s, e, err = validate_date_range(start_date, end_date)
        if err:
            return None, None, None, err
        return s, e, f'Custom ({s} to {e})', None

    anchor = utc_now().date()
    if reference_date:
        s, _, err = validate_date_range(reference_date, None)
        if err:
            return None, None, None, err
        anchor = datetime.strptime(s, '%Y-%m-%d').date()
    elif month:
        try:
            y, m = map(int, month.strip().split('-'))
            anchor = date(y, m, 1)
        except (ValueError, AttributeError):
            return None, None, None, 'month must be in YYYY-MM format.'

    if report_type == 'weekly':
        start = anchor - timedelta(days=anchor.weekday())
        end = start + timedelta(days=6)
        label = f'Weekly ({start.isoformat()} to {end.isoformat()})'
        return start.isoformat(), end.isoformat(), label, None

    if report_type == 'monthly':
        last_day = calendar.monthrange(anchor.year, anchor.month)[1]
        start = date(anchor.year, anchor.month, 1)
        end = date(anchor.year, anchor.month, last_day)
        label = f'Monthly ({start.strftime("%B %Y")})'
        return start.isoformat(), end.isoformat(), label, None

    if report_type == 'quarterly':
        q = (anchor.month - 1) // 3 + 1
        start_month = (q - 1) * 3 + 1
        end_month = start_month + 2
        last_day = calendar.monthrange(anchor.year, end_month)[1]
        start = date(anchor.year, start_month, 1)
        end = date(anchor.year, end_month, last_day)
        label = f'Q{q} {anchor.year} ({start.isoformat()} to {end.isoformat()})'
        return start.isoformat(), end.isoformat(), label, None

    # yearly
    start = date(anchor.year, 1, 1)
    end = date(anchor.year, 12, 31)
    label = f'Annual {anchor.year}'
    return start.isoformat(), end.isoformat(), label, None


def _build_observations(overview, categories, currency):
    obs = []
    if overview['transaction_count'] == 0:
        obs.append('No recorded transactions fall inside the selected reporting window.')
        return obs

    if overview['total_income'] > 0:
        obs.append(
            f"Retained {_ascii_money(overview['net_savings'], currency)} in net savings "
            f"({overview['savings_rate_pct']}% savings rate) across {overview['transaction_count']} transactions."
        )
    else:
        obs.append(
            f"Logged {_ascii_money(overview['total_expenses'], currency)} in expenses with no recorded income inside this period."
        )

    if overview['highest_spending_category']:
        top = overview['highest_spending_category']
        obs.append(
            f"Highest expense category: {top['category']} at {_ascii_money(top['amount'], currency)} ({top['share_pct']}% of expenses)."
        )

    if overview['budget_utilization_pct'] is not None:
        util = overview['budget_utilization_pct']
        status = 'exceeded monthly budget' if util > 100 else 'within monthly budget'
        obs.append(f"Budget utilization stands at {util}% ({status}).")

    if overview['goals_summary']['total_target'] > 0:
        obs.append(
            f"Savings goals are {overview['savings_goal_completion_pct']}% funded "
            f"({_ascii_money(overview['goals_summary']['total_saved'], currency)} / "
            f"{_ascii_money(overview['goals_summary']['total_target'], currency)})."
        )
    if len(categories['expense_categories']) > 1:
        second = categories['expense_categories'][1]
        obs.append(
            f"Second largest category: {second['category']} ({_ascii_money(second['actual'], currency)}, {second['share_pct']}%)."
        )
    return obs


def serialize_report(doc):
    return {
        'id': str(doc['_id']),
        'user_id': doc['user_id'],
        'report_type': doc['report_type'],
        'period_label': doc['period_label'],
        'start_date': doc['start_date'],
        'end_date': doc['end_date'],
        'currency': doc.get('currency', 'INR'),
        'summary': doc.get('summary', {}),
        'category_breakdown': doc.get('category_breakdown', []),
        'income_sources': doc.get('income_sources', []),
        'trends': doc.get('trends', []),
        'observations': doc.get('observations', []),
        'transactions_count': doc.get('transactions_count', 0),
        'created_at': doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at'),
    }


def generate_report(user_id, payload=None):
    """Aggregate report metrics for the requested period and persist report metadata in MongoDB."""
    payload = payload or {}
    report_type = str(payload.get('report_type') or 'monthly').strip().lower()
    start_date, end_date, label, err = _resolve_report_bounds(
        report_type,
        start_date=payload.get('start_date'),
        end_date=payload.get('end_date'),
        month=payload.get('month'),
        reference_date=payload.get('reference_date'),
    )
    if err:
        return None, err, 400

    granularity = 'weekly' if report_type == 'weekly' else 'monthly'
    overview = get_analytics_overview(user_id, start_date=start_date, end_date=end_date, granularity=granularity)
    categories = get_category_breakdown(user_id, start_date=start_date, end_date=end_date)
    series_data = get_income_expenses_series(user_id, start_date=start_date, end_date=end_date, granularity=granularity)
    txs = fetch_filtered_transactions(user_id, start_date=start_date, end_date=end_date)
    currency = overview['currency']
    observations = _build_observations(overview, categories, currency)

    now = utc_now()
    doc = {
        'user_id': user_id,
        'report_type': report_type,
        'period_label': label,
        'start_date': start_date,
        'end_date': end_date,
        'currency': currency,
        'summary': {
            'total_income': overview['total_income'],
            'total_expenses': overview['total_expenses'],
            'net_savings': overview['net_savings'],
            'savings_rate_pct': overview['savings_rate_pct'],
            'average_daily_spending': overview['average_daily_spending'],
            'monthly_budget': overview['monthly_budget'],
            'budget_utilization_pct': overview['budget_utilization_pct'],
            'savings_goal_completion_pct': overview['savings_goal_completion_pct'],
        },
        'category_breakdown': categories['expense_categories'],
        'income_sources': overview['income_sources'],
        'trends': series_data['series'],
        'observations': observations,
        'transactions_count': len(txs),
        'created_at': now,
    }

    db = get_db()
    res = db.reports.insert_one(doc)
    doc['_id'] = res.inserted_id
    return serialize_report(doc), None, 201


def list_reports(user_id):
    db = get_db()
    docs = list(db.reports.find({'user_id': user_id}).sort([('created_at', DESCENDING)]).limit(30))
    return [serialize_report(d) for d in docs]


def get_report_by_id(user_id, report_id):
    oid, _ = parse_object_id(report_id)
    if not oid:
        return None, 'Invalid report ID.', 400
    db = get_db()
    doc = db.reports.find_one({'_id': oid, 'user_id': user_id})
    if not doc:
        return None, 'Report not found.', 404
    return doc, None, 200


class _FinMindReportPDF(FPDF):
    def __init__(self, period_label, generated_at):
        super().__init__()
        self.period_label = period_label
        self.generated_at = generated_at
        self.alias_nb_pages()

    def header(self):
        self.set_fill_color(22, 125, 90)
        self.rect(0, 0, 210, 22, 'F')
        self.set_text_color(255, 255, 255)
        self.set_font('Helvetica', 'B', 14)
        self.set_xy(12, 6)
        self.cell(120, 7, 'FinMind AI - Financial Intelligence Report')
        self.set_font('Helvetica', '', 9)
        self.set_xy(12, 13)
        self.cell(185, 5, f'{self.period_label} | Generated: {self.generated_at}')
        self.ln(16)

    def footer(self):
        self.set_y(-13)
        self.set_font('Helvetica', 'I', 8)
        self.set_text_color(100, 116, 139)
        self.cell(0, 8, f'FinMind AI Confidential Personal Report  |  Page {self.page_no()}/{{nb}}', align='C')


def _safe_ascii(text):
    return str(text or '').encode('latin-1', errors='replace').decode('latin-1')


def render_report_download(user_id, report_id, fmt='pdf'):
    """Build a PDF or CSV binary payload for an owned report."""
    fmt = str(fmt or 'pdf').strip().lower()
    if fmt not in ('pdf', 'csv'):
        return None, None, None, 'Download format must be pdf or csv.', 400

    doc, err, status = get_report_by_id(user_id, report_id)
    if err:
        return None, None, None, err, status

    txs = fetch_filtered_transactions(user_id, start_date=doc['start_date'], end_date=doc['end_date'])
    currency = doc.get('currency', 'INR')
    summary = doc.get('summary', {})
    base_filename = f"finmind-report-{doc['report_type']}-{doc['start_date']}-to-{doc['end_date']}"

    if fmt == 'csv':
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(['FinMind AI Financial Report', doc['period_label']])
        writer.writerow(['Generated At (UTC)', doc['created_at'].isoformat() if isinstance(doc.get('created_at'), datetime) else doc.get('created_at')])
        writer.writerow([])
        writer.writerow(['Financial Summary Metric', f'Value ({currency})'])
        writer.writerow(['Total Income', summary.get('total_income', 0)])
        writer.writerow(['Total Expenses', summary.get('total_expenses', 0)])
        writer.writerow(['Net Savings', summary.get('net_savings', 0)])
        writer.writerow(['Savings Rate (%)', summary.get('savings_rate_pct', 0)])
        writer.writerow(['Budget Utilization (%)', summary.get('budget_utilization_pct') if summary.get('budget_utilization_pct') is not None else 'N/A'])
        writer.writerow(['Savings Goal Completion (%)', summary.get('savings_goal_completion_pct', 0)])
        writer.writerow([])
        writer.writerow(['Date', 'Title', 'Category', 'Type', f'Amount ({currency})'])
        for tx in txs:
            writer.writerow([
                tx.get('date', ''),
                tx.get('title', ''),
                tx.get('category', ''),
                tx.get('type', ''),
                tx.get('amount', 0),
            ])
        return buf.getvalue().encode('utf-8'), 'text/csv; charset=utf-8', f'{base_filename}.csv', None, 200

    # PDF generation via fpdf2
    gen_str = (
        doc['created_at'].strftime('%Y-%m-%d %H:%M UTC')
        if isinstance(doc.get('created_at'), datetime)
        else str(doc.get('created_at', ''))[:16]
    )
    pdf = _FinMindReportPDF(_safe_ascii(doc['period_label']), _safe_ascii(gen_str))
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_page()

    # Summary Section
    pdf.set_text_color(23, 43, 37)
    pdf.set_font('Helvetica', 'B', 11)
    pdf.set_x(pdf.l_margin)
    pdf.cell(pdf.epw, 8, '1. Executive Financial Summary', new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font('Helvetica', '', 9.5)

    summary_rows = [
        ('Total Income', _ascii_money(summary.get('total_income', 0), currency), 'Total Expenses', _ascii_money(summary.get('total_expenses', 0), currency)),
        ('Net Savings', _ascii_money(summary.get('net_savings', 0), currency), 'Savings Rate', f"{summary.get('savings_rate_pct', 0)}%"),
        ('Avg Daily Spend', _ascii_money(summary.get('average_daily_spending', 0), currency), 'Budget Utilization', f"{summary.get('budget_utilization_pct')}%" if summary.get('budget_utilization_pct') is not None else 'Not Set'),
        ('Goal Completion', f"{summary.get('savings_goal_completion_pct', 0)}%", 'Transactions', str(doc.get('transactions_count', 0))),
    ]
    for k1, v1, k2, v2 in summary_rows:
        pdf.set_fill_color(247, 249, 252)
        pdf.cell(38, 7, _safe_ascii(k1), border=1, fill=True)
        pdf.cell(55, 7, _safe_ascii(v1), border=1)
        pdf.cell(42, 7, _safe_ascii(k2), border=1, fill=True)
        pdf.cell(55, 7, _safe_ascii(v2), border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(5)
    pdf.set_x(pdf.l_margin)
    pdf.set_font('Helvetica', 'B', 11)
    pdf.cell(pdf.epw, 8, '2. Category Breakdown & Distribution Chart', new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    cats = doc.get('category_breakdown', [])
    if not cats:
        pdf.set_font('Helvetica', 'I', 9.5)
        pdf.cell(pdf.epw, 7, 'No expense categories recorded in this period.', new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    else:
        pdf.set_font('Helvetica', 'B', 9)
        pdf.set_fill_color(228, 244, 235)
        pdf.cell(45, 7, 'Category', border=1, fill=True)
        pdf.cell(35, 7, 'Amount', border=1, fill=True, align='R')
        pdf.cell(25, 7, 'Share', border=1, fill=True, align='R')
        pdf.cell(85, 7, 'Visual Share', border=1, fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font('Helvetica', '', 9)
        for item in cats[:12]:
            pdf.cell(45, 7, _safe_ascii(item['category']), border=1)
            pdf.cell(35, 7, _safe_ascii(_ascii_money(item['actual'], currency)), border=1, align='R')
            pdf.cell(25, 7, f"{item['share_pct']}%", border=1, align='R')
            x_bar = pdf.get_x() + 3
            y_bar = pdf.get_y() + 2
            pdf.cell(85, 7, '', border=1, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            bar_w = max(1.0, (min(100.0, float(item['share_pct'])) / 100.0) * 76.0)
            pdf.set_fill_color(22, 125, 90)
            pdf.rect(x_bar, y_bar, bar_w, 3, 'F')

    pdf.ln(5)
    pdf.set_x(pdf.l_margin)
    pdf.set_font('Helvetica', 'B', 11)
    pdf.cell(pdf.epw, 8, '3. Financial Observations', new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font('Helvetica', '', 9.5)
    for line in doc.get('observations', []):
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(pdf.epw, 6, _safe_ascii(f'- {line}'), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    if txs:
        pdf.ln(4)
        pdf.set_x(pdf.l_margin)
        pdf.set_font('Helvetica', 'B', 11)
        pdf.cell(pdf.epw, 8, f'4. Transaction Ledger (Showing up to 40 of {len(txs)})', new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font('Helvetica', 'B', 8.5)
        pdf.set_fill_color(228, 244, 235)
        pdf.cell(26, 6.5, 'Date', border=1, fill=True)
        pdf.cell(72, 6.5, 'Title', border=1, fill=True)
        pdf.cell(34, 6.5, 'Category', border=1, fill=True)
        pdf.cell(22, 6.5, 'Type', border=1, fill=True)
        pdf.cell(36, 6.5, 'Amount', border=1, fill=True, align='R', new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font('Helvetica', '', 8.5)
        for tx in reversed(txs[-40:]):
            pdf.cell(26, 6, _safe_ascii(tx.get('date', '')), border=1)
            pdf.cell(72, 6, _safe_ascii(str(tx.get('title', ''))[:38]), border=1)
            pdf.cell(34, 6, _safe_ascii(str(tx.get('category', ''))[:18]), border=1)
            pdf.cell(22, 6, _safe_ascii(tx.get('type', '')), border=1)
            pdf.cell(36, 6, _safe_ascii(_ascii_money(tx.get('amount', 0), currency)), border=1, align='R', new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf_bytes = bytes(pdf.output())
    return pdf_bytes, 'application/pdf', f'{base_filename}.pdf', None, 200
